# Despliegue

Esta carpeta reúne los archivos de despliegue del backend en producción:
`bootstrap-vm.sh` (aprovisionamiento de la instancia), `deploy.sh` (validación y
despliegue de una imagen), `docker-compose.prod.yml`, `Caddyfile`, `init-db.sh`,
`backup-db.sh`, `restore-db.sh` y los ejemplos de variables `.env`.

El procedimiento completo está en
[`Desarrollo/docs/despliegue-produccion.md`](../docs/despliegue-produccion.md).

## Respaldos

`backup-db.sh` ejecuta un `pg_dump` lógico diario a las 03:15 UTC y conserva los
archivos `KEEP_DAYS` días (7 por defecto). Los respaldos más antiguos se
eliminan con la rotación local.

Si `BACKUP_S3_BUCKET` está definido, después del volcado local el script cifra
el archivo con la clave pública GPG del equipo y lo sube a un bucket privado de
S3 de la misma cuenta:

1. Cifra con `gpg --batch --trust-model always --recipient-file
   "$BACKUP_GPG_PUBLIC_KEY" --encrypt`. La ruta de la clave pública es
   `BACKUP_GPG_PUBLIC_KEY` (por defecto `/opt/agendapro/backup-public.asc`). La
   clave privada **nunca** se copia a la VM.
2. Sube `backups/AAAA/MM/agendapro-<marca UTC>.dump.gpg` con la CLI de AWS en la
   imagen Docker fijada `amazon/aws-cli:2.37.9`, usando el rol de instancia
   (IMDSv2). No se guardan claves de acceso en archivos.
3. Verifica con `head-object` que el tamaño remoto coincide con el local, borra
   el cifrado temporal y deja el volcado local intacto.

Si el cifrado o la subida fallan, el volcado local se conserva, se imprime el
error y el script termina con código distinto de cero para que la unidad de
systemd quede en fallo. Sin `BACKUP_S3_BUCKET`, el comportamiento es el
anterior: solo respaldo local y salida 0.

La vida útil es de **30 días en S3** (regla de ciclo de vida de la plantilla) y
**7 días en el disco local**. La plantilla de CloudFormation crea el bucket, el
rol de instancia y el perfil con permisos mínimos (`s3:PutObject` y
`s3:GetObject` sobre `backups/*`, `s3:ListBucket` limitado al prefijo).

### Claves GPG

Genera el par **fuera de la VM**, en una máquina de confianza:

```bash
gpg --quick-generate-key 'AgendaPro Backups <respaldos@example.org>' rsa3072 encr 5y
gpg --armor --export 'AgendaPro Backups' > backup-public.asc
```

Copia solo `backup-public.asc` a `/opt/agendapro/` en la VM (o indica otra ruta
con `BACKUP_GPG_PUBLIC_KEY`). Guarda la clave privada y su frase de paso en el
gestor de secretos del equipo; sin ella no se puede restaurar. No la subas al
repositorio ni a la instancia.

### Restaurar

`restore-db.sh` descarga el respaldo cifrado más reciente (o la clave indicada),
lo descifra con la clave privada proporcionada en el momento y lo aplica a una
base desechable:

```bash
sudo BACKUP_S3_BUCKET=agendapro-backups-<cuenta>-us-east-2 \
  ./restore-db.sh --private-key /ruta/segura/backup-private.asc
```

- `--s3-key backups/AAAA/MM/agendapro-....dump.gpg` restaura uno concreto.
- `--target <base>` cambia la base desechable (por defecto `agendapro_restore`).
- Restaurar sobre producción exige `--target production --yes`.
- Al final imprime el número de filas de las tablas principales
  (`clinicas pacientes citas procedimientos usuarios`) presentes en el respaldo.

### Costo y caducidad del plan

S3 Standard cuesta aproximadamente **USD 0,023 por GB-mes** (región Ohio); unos
pocos MB de respaldos diarios son centavos, pero **consumen créditos del Free
plan**. El plan gratuito de una cuenta creada después del 15 de julio de 2025
**cierra a los seis meses** si no se actualiza; al cerrarse se pierde también el
bucket de respaldos. Descarga periódicamente una copia cifrada fuera de AWS o
actualiza el plan antes de esa fecha. El detalle de recursos y costos está en
[`aws/README.md`](aws/README.md).

### Datos de clínicas dadas de baja

Cuando la plataforma elimina una clínica (RF16), la purga de sus filas es
inmediata y transaccional: solo queda una fila «lápida» con el identificador, el
slug reservado y la fecha de eliminación. Sin embargo, los respaldos diarios
anteriores a la baja conservan los datos eliminados hasta que la rotación los
borra, es decir, como máximo **7 días** con la configuración por defecto. Pasado
ese plazo no queda copia de los datos de la clínica fuera de la base de datos en
producción.
