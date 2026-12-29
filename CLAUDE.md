# CRM Engel

- El dueño no es programador: responder en español rioplatense, simple, con pasos numerados y nombres exactos de botones.
- **Antes de cambiar algo, leer `docs/CAMBIOS.md`**: cómo se compone la página, qué comparten las pantallas y las decisiones
  del dueño que no hay que deshacer.
- **En cada cambio**, seguir la sección 1 de ese archivo: anotar el pedido y las pantallas previstas, correr las pruebas y
  `node tests/auditar.mjs`, y contarle al dueño qué pantallas cambiaron. Si cambió una no prevista, resolverlo antes de publicar.
- Pruebas: las de `.github/workflows/pruebas.yml`; si cambia `supabase/`, también `bash scripts/probar-sql.sh`.
- La rama que se publica está en `docs/MEMORIA.md`. Repositorio público: sin datos reales de clientes ni claves.
