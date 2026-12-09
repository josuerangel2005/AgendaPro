# Despliegue

Esta carpeta reúne los archivos de despliegue del backend en producción:
`bootstrap-vm.sh` (aprovisionamiento de la instancia), `deploy.sh` (validación y
despliegue de una imagen), `docker-compose.prod.yml`, `Caddyfile`, `init-db.sh`,
`backup-db.sh` y los ejemplos de variables `.env`.

El procedimiento completo está en
[`Desarrollo/docs/despliegue-produccion.md`](../docs/despliegue-produccion.md).

## Respaldos

`backup-db.sh` ejecuta un `pg_dump` lógico diario a las 03:15 UTC y conserva los
archivos `KEEP_DAYS` días (7 por defecto). Los respaldos más antiguos se
eliminan con la rotación; la copia fuera de la instancia es un paso manual
documentado en [`pipeline-ci-cd.md`](../docs/pipeline-ci-cd.md).

### Datos de clínicas dadas de baja

Cuando la plataforma elimina una clínica (RF16), la purga de sus filas es
inmediata y transaccional: solo queda una fila «lápida» con el identificador, el
slug reservado y la fecha de eliminación. Sin embargo, los respaldos diarios
anteriores a la baja conservan los datos eliminados hasta que la rotación los
borra, es decir, como máximo **7 días** con la configuración por defecto. Pasado
ese plazo no queda copia de los datos de la clínica fuera de la base de datos en
producción.
