# Psicólogos

Contrato: [módulo de psicólogos](../../../../specs/psychologists.spec.md).

Controller delgado, service LINQ async. Reutiliza `PersonMapping` de People para nombre completo. DTO propio (`PsychologistResponse`) sin exponer entidad EF. Autorización por rol vía `[Authorize(Roles = "Psychologist")]`; claim `role` ya viaja en el JWT (ver `specs/auth.spec.md`). Sin endpoints de escritura en esta entrega. La consulta filtra `IsActive`: ficha inexistente o inactiva devuelve `null` y el controller responde `404`.
