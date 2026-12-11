import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  QueryCommand,
  DeleteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "node:crypto";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const TABLE = process.env.TABLE_NAME;

const respuesta = (codigo, cuerpo) => ({
  statusCode: codigo,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(cuerpo),
});

export const handler = async (event) => {
  const userId = event.requestContext.authorizer.jwt.claims.sub;
  const metodo = event.requestContext.http.method;
  const taskId = event.pathParameters?.id;

  if (metodo === "GET") {
    const r = await db.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "userId = :u",
        ExpressionAttributeValues: { ":u": userId },
      })
    );
    return respuesta(200, r.Items);
  }

  if (metodo === "POST") {
    const { titulo } = JSON.parse(event.body || "{}");
    if (!titulo) return respuesta(400, { mensaje: "Falta el título" });
    const item = {
      userId,
      taskId: randomUUID(),
      titulo,
      hecha: false,
      creada: new Date().toISOString(),
    };
    await db.send(new PutCommand({ TableName: TABLE, Item: item }));
    return respuesta(201, item);
  }

  if (metodo === "PUT" && taskId) {
    const { hecha } = JSON.parse(event.body || "{}");
    try {
      await db.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: { userId, taskId },
          UpdateExpression: "SET hecha = :h",
          ConditionExpression: "attribute_exists(taskId)",
          ExpressionAttributeValues: { ":h": Boolean(hecha) },
        })
      );
    } catch (e) {
      if (e.name === "ConditionalCheckFailedException") {
        return respuesta(404, { mensaje: "Tarea no encontrada" });
      }
      throw e;
    }
    return respuesta(200, { taskId, hecha: Boolean(hecha) });
  }

  if (metodo === "DELETE" && taskId) {
    await db.send(new DeleteCommand({ TableName: TABLE, Key: { userId, taskId } }));
    return respuesta(200, { taskId });
  }

  return respuesta(400, { mensaje: "Petición no válida" });
};