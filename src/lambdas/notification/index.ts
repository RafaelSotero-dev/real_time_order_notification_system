import { EventBridgeEvent, Context } from "aws-lambda";
import { SNS } from "aws-sdk";

export const isLocal = process.env.LOCALSTACK === "true";

const sns = new SNS({
  region: "us-east-1",
  ...(isLocal && {
    endpoint: "http://host.docker.internal:4566",
    credentials: {
      accessKeyId: "test",
      secretAccessKey: "test",
    },
  }),
});

export const handler = async (
  event: EventBridgeEvent<
    "Notification",
    {
      eventVersion: string;
      orderId: string;
      userId: string;
      status: string;
      createdAt: string;
    }
  >,
  _context: Context,
) => {
  const { orderId, status, userId } = event.detail;

  console.log(
    `Mensagem Recebida!! OrderId: ${orderId}, UserId ${userId}, Status ${status}`,
  );

  try {
    console.log("TOPIC_ARN:", process.env.TOPIC_ARN);
    const result = await sns
      .publish({
        TopicArn: process.env.TOPIC_ARN,
        Message: JSON.stringify({
          orderId,
          userId,
          status,
        }),
      })
      .promise();
    console.log("SNS RESULT:", JSON.stringify(result));
  } catch (error) {
    console.error("Erro ao publicar mensagem no SNS", error);
    return;
  }

  return;
};
