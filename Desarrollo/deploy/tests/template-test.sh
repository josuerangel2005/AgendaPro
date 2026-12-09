#!/usr/bin/env bash
# Structural checks for the CloudFormation template. Guards the fixes that make
# the off-site backup work on the real server: IMDSv2 must stay required but the
# hop limit must allow the AWS CLI Docker container to reach the metadata
# service, and the backup role must stay least-privilege.
set -euo pipefail

template="${TEMPLATE:-$(cd "$(dirname "$0")/../aws" && pwd)/agendapro-free-tier.yaml}"

if ! command -v python3 >/dev/null 2>&1; then
  printf 'python3 is required for %s\n' "$0" >&2
  exit 1
fi

python3 - "$template" <<'PY'
import sys

try:
    import yaml
except ImportError:
    print('FAIL: PyYAML is not installed', file=sys.stderr)
    sys.exit(1)

path = sys.argv[1]


class CfnLoader(yaml.SafeLoader):
    pass


def intrinsic(loader, tag_suffix, node):
    if isinstance(node, yaml.ScalarNode):
        return loader.construct_scalar(node)
    if isinstance(node, yaml.SequenceNode):
        return loader.construct_sequence(node)
    if isinstance(node, yaml.MappingNode):
        return loader.construct_mapping(node)
    return None


CfnLoader.add_multi_constructor('!', intrinsic)

with open(path, encoding='utf-8') as handle:
    template = yaml.load(handle, Loader=CfnLoader)

failures = []


def check(condition, message):
    if not condition:
        failures.append(message)


resources = template.get('Resources', {})

api = resources.get('ApiInstance', {})
metadata = api.get('Properties', {}).get('MetadataOptions', {})
check(metadata.get('HttpTokens') == 'required',
      'ApiInstance MetadataOptions.HttpTokens must be required (IMDSv2)')
hop = metadata.get('HttpPutResponseHopLimit')
check(isinstance(hop, int) and hop >= 2,
      'ApiInstance MetadataOptions.HttpPutResponseHopLimit must be >= 2 for the '
      'AWS CLI Docker container (got %r)' % (hop,))

role = resources.get('BackupRole', {})
actions = []
for policy in role.get('Properties', {}).get('Policies', []):
    for statement in policy.get('PolicyDocument', {}).get('Statement', []):
        action = statement.get('Action', [])
        if isinstance(action, str):
            action = [action]
        actions.extend(action)

for forbidden in [a for a in actions if a == 's3:*' or a.startswith('s3:Delete')]:
    failures.append('BackupRole must not grant %s' % forbidden)

for required in ('s3:PutObject', 's3:GetObject', 's3:ListBucket'):
    check(required in actions, 'BackupRole is missing %s' % required)

if failures:
    for failure in failures:
        print('FAIL: %s' % failure)
    sys.exit(1)

print('PASS CloudFormation backup template structure')
PY
