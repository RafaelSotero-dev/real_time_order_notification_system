import { SQSEvent, Context } from "aws-lambda";
import { DynamoDB } from "aws-sdk";
import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";

export const isLocal = process.env.LOCALSTACK === "true";

type OrderCreatedDetail = {
  eventVersion: string;
  orderId: string;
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
        UpdateExpression: "SET #status = :status",
        ConditionExpression:
          "attribute_not_exists(#status) OR #status = :expectedStatus",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: {
          ":status": {
            S: "PROCESSING",
          },
          ":expectedStatus": {
            S: "CREATED",
          },
        },
      });

      const response = await updatedToProcessing.promise();

      console.log(response.$response);

      await processOrder(detail.orderId);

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
        UpdateExpression: "SET #status = :status",
        ConditionExpression: "#status = :expectedStatus",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: {
          ":status": {
            S: "DONE",
          },
          ":expectedStatus": {
            S: "PROCESSING",
          },
        },
      });

      console.log("Atualizando para DONE com status esperado PROCESSING");

      await updatedToDone.promise();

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
