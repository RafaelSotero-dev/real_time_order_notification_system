import { SQSEvent, Context } from "aws-lambda";
import { DynamoDB, EventBridge } from "aws-sdk";
import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";

const isLocal = process.env.LOCALSTACK === "true";

type OrderCreatedDetail = {
  eventVersion: string;
  orderId: string;
  userId: string;
  createdAt: string;
};

const client = new DynamoDB({
  region: "us-east-1",
  ...(isLocal && {
    accountId: "000000000000",
    endpoint: "http://host.docker.internal:4566",
    credentials: {
      accessKeyId: "test",
      secretAccessKey: "test",
    },
  }),
});

const eventBridge = new EventBridge({
  region: "us-east-1",
  ...(isLocal && {
    accountId: "000000000000",
    endpoint: "http://host.docker.internal:4566",
    credentials: {
      accessKeyId: "test",
      secretAccessKey: "test",
    },
  }),
});

const processOrder = (orderId: string) =>
  new Promise((r) => {
    console.log(`Processando pedido ${orderId}`);
    return setTimeout(r, 2000);
  });

export const handler = async (event: SQSEvent, ctx: Context) => {
  for (const record of event.Records) {
    try {
      const body = JSON.parse(record.body);
      const detail = body.detail as OrderCreatedDetail;

      if (!detail?.orderId) {
        console.warn("Mensagem inválida", record.body);
        continue;
      }

      console.log({
        requestId: ctx.awsRequestId,
        messageId: record.messageId,
        orderId: detail.orderId,
      });

      let now = new Date().toLocaleString("pt-br", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h24",
      });

      const updatedToProcessing = client.updateItem({
        TableName: "orders",
        Key: {
          orderId: {
            S: detail.orderId,
          },
          createdAt: {
            S: detail.createdAt,
          },
        },
        UpdateExpression: "SET #status = :status, #updatedAt = :updatedAt",
        ConditionExpression:
          "attribute_not_exists(#status) OR #status = :expectedStatus",
        ExpressionAttributeNames: {
          "#status": "status",
          "#updatedAt": "updatedAt",
        },
        ExpressionAttributeValues: {
          ":status": {
            S: "PROCESSING",
          },
          ":expectedStatus": {
            S: "CREATED",
          },
          ":updatedAt": {
            S: now,
          },
        },
      });

      await updatedToProcessing.promise();

      now = new Date().toLocaleString("pt-br", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h24",
      });

      const eventProcessing = eventBridge.putEvents({
        Entries: [
          {
            EventBusName: "notification-bus",
            Source: "notification.service",
            DetailType: "Notification",
            Detail: JSON.stringify({
              eventVersion: detail.eventVersion,
              orderId: detail.orderId,
              userId: detail.userId,
              status: "PROCESSING",
              createdAt: now,
            }),
          },
        ],
      });

      await eventProcessing.send();

      await processOrder(detail.orderId);

      now = new Date().toLocaleString("pt-br", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h24",
      });

      const updatedToDone = client.updateItem({
        TableName: "orders",
        Key: {
          orderId: {
            S: detail.orderId,
          },
          createdAt: {
            S: detail.createdAt,
          },
        },
        UpdateExpression: "SET #status = :status, #updatedAt = :updatedAt",
        ConditionExpression: "#status = :expectedStatus",
        ExpressionAttributeNames: {
          "#status": "status",
          "#updatedAt": "updatedAt",
        },
        ExpressionAttributeValues: {
          ":status": {
            S: "DONE",
          },
          ":expectedStatus": {
            S: "PROCESSING",
          },
          ":updatedAt": {
            S: now,
          },
        },
      });

      console.log("Atualizando para DONE com status esperado PROCESSING");

      await updatedToDone.promise();

      const eventDone = eventBridge.putEvents({
        Entries: [
          {
            EventBusName: "notification-bus",
            Source: "notification.service",
            DetailType: "Notification",
            Detail: JSON.stringify({
              eventVersion: detail.eventVersion,
              orderId: detail.orderId,
              userId: detail.userId,
              status: "DONE",
              createdAt: now,
            }),
          },
        ],
      });

      await eventDone.send();

      console.log("Order completed successfully.");
    } catch (error: unknown) {
      if (
        error instanceof ConditionalCheckFailedException &&
        error.name === "ConditionalCheckFailedException"
      ) {
        console.log("Pedido já processado, ignorando");
        continue;
      }

      console.error(`Error processing message: ${error}`, {
        error,
        messageId: record.messageId,
      });

      throw error;
    }
  }
};
