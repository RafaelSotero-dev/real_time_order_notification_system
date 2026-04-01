import { APIGatewayProxyEvent, Context } from "aws-lambda";
import { DynamoDB, EventBridge } from "aws-sdk";
import { randomUUID } from "node:crypto";

const isLocal = process.env.LOCALSTACK === "true";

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

export const handler = async (
  event: APIGatewayProxyEvent,
  _context: Context,
) => {
  try {
    const body = event.body;

    if (!body) {
      return {
        statusCode: 422,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Allow-Method":
            "POST, GET, PUT, PATH, DELETE, OPTIONS",
        },
        body: JSON.stringify({
          message: "Malformed request",
        }),
      };
    }

    const parsedBody: { ordered: boolean; userId: number } = JSON.parse(body);

    if (!parsedBody.ordered && !parsedBody.userId) {
      return {
        statusCode: 500,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Allow-Method":
            "POST, GET, PUT, PATH, DELETE, OPTIONS",
        },
        body: JSON.stringify({
          message: "Malformed request.",
        }),
      };
    }

    const orderId = randomUUID();
    console.log(orderId, parsedBody.userId);

    const now = new Date().toLocaleString("pt-br", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h24",
    });

    const inputCommand = client.putItem({
      TableName: "orders",
      Item: {
        orderId: {
          S: orderId,
        },
        userId: {
          S: String(parsedBody.userId),
        },
        status: {
          S: "CREATED",
        },
        updatedAt: {
          S: now,
        },
        createdAt: {
          S: now,
        },
      },
    });

    await inputCommand.promise();

    const eventBus = eventBridge.putEvents({
      Entries: [
        {
          Source: "order.service",
          DetailType: "OrderCreated",
          Detail: JSON.stringify({
            eventVersion: "1.1",
            orderId,
            userId: parsedBody.userId,
            createdAt: now,
          }),
          EventBusName: "order-bus",
        },
      ],
    });

    await eventBus.send();

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Method": "POST, GET, PUT, PATH, DELETE, OPTIONS",
      },
      body: JSON.stringify({
        message: orderId,
      }),
    };
  } catch (err) {
    console.error(err);
    return {
      statusCode: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Method": "POST, GET, PUT, PATH, DELETE, OPTIONS",
      },
      body: JSON.stringify({
        message: "There was an error. Please try again later.",
      }),
    };
  }
};
