# Módulo de Psicólogos

## Alcance

- Vincula un empleado existente al rol institucional de atención psicológica.
- Agrega el permiso de cuenta `Psychologist` al sistema de autenticación.
- Base para agenda de citas, clasificación y expediente clínico (fases siguientes).
- Sin horarios, citas ni instrumentos clínicos en esta entrega.

## Modelo

- `psychologists`: ficha por persona; PK/FK `person_id` referencia `employees.person_id`. Cédula profesional opcional, especialidad opcional, vigencia (`is_active`) propia e independiente de la vigencia del empleado.
- Un empleado puede tener como máximo una ficha de psicólogo.
- Baja del empleado no borra la ficha de psicólogo; ambas vigencias son independientes.
- `users.role` admite ahora `Admin`, `User`, `Psychologist`. El constraint `ck_users_role` se actualiza para aceptar el nuevo valor.
- Que una cuenta tenga rol `Psychologist` sin ficha vigente en `psychologists` es un estado de datos inconsistente; no se impide por constraint SQL (evita acoplar `users` a `psychologists`), se maneja como `404` en la consulta de ficha.

## API

`GET /api/psychologists/me`: sesión activa con rol `Psychologist`. Devuelve ficha de psicólogo + datos de empleado + persona (mismo shape que `EmployeeResponse` de People, agregando cédula y especialidad).

- `200` ficha propia.
- `401` sin sesión o cuenta deshabilitada.
- `403` sesión válida con rol distinto de `Psychologist`.
- `404` cuenta con rol `Psychologist` sin ficha vigente en `psychologists`. "Vigente" significa que la ficha existe **y** `is_active = true`; una ficha dada de baja se trata igual que una ficha inexistente (inconsistencia de datos). Mensaje: "La cuenta no tiene una ficha de psicólogo vigente."

`UserResponse.role` (contrato de `specs/auth.spec.md`) ahora acepta `"Admin" | "User" | "Psychologist"`. Sin cambios en `POST /api/auth/login`, `GET /api/auth/me` ni `POST /api/auth/logout` salvo el nuevo valor posible de `role`.

## Aceptación

- Una cuenta con rol `Psychologist` inicia sesión igual que cualquier otra cuenta; `/api/auth/me` devuelve `role: "Psychologist"`.
- `GET /api/psychologists/me` devuelve la ficha completa solo al titular de la sesión; nunca acepta un `personId` ajeno.
- Intentar `GET /api/psychologists/me` con rol distinto de `Psychologist` devuelve `403`, no `404`.
- Una ficha con `is_active = false` devuelve `404`; nunca se expone una ficha dada de baja.
- La semilla de desarrollo agrega al menos un psicólogo demo: empleado existente + ficha `psychologists` + cuenta con rol `Psychologist`, misma contraseña demo compartida (`TecNM-Demo-2026!`).
- Reglas transversales de `specs/auth.spec.md` (sesión, JWT, prevención de doble petición) aplican sin excepción a este rol.
