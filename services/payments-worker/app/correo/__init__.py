"""Correos transaccionales: payments-worker vacía email_outbox (la llenan
api-core y este worker en la misma transacción de cada hecho), arma cada
correo con app/correo/plantillas.py y lo manda por Resend."""
