import * as Apigateway from "aws-cdk-lib/aws-apigateway";
import * as Lambda from "aws-cdk-lib/aws-lambda";
import * as Dynamo from "aws-cdk-lib/aws-dynamodb";
import * as SQS from "aws-cdk-lib/aws-sqs";
import * as Event from "aws-cdk-lib/aws-events";
import * as Target from "aws-cdk-lib/aws-events-targets";
import * as LambdaEventSources from "aws-cdk-lib/aws-lambda-event-sources";
import * as SNS from "aws-cdk-lib/aws-sns";
import * as SUBSCRIPTION from "aws-cdk-lib/aws-sns-subscriptions";
import * as cdk from "aws-cdk-lib/core";
import { Construct } from "constructs";

interface CdkStackProps extends cdk.StackProps {
  loadBalancerDnsName: string;
  isLocal: boolean;
  snsTopic: SNS.Topic
}

export class CdkStack extends cdk.Stack {
  private ingressLambdaPatch = "src/lambdas/ingress";
  private workerLambdaPatch = "src/lambdas/workers";
  private notificationLambdaPatch = "src/lambdas/notification";

  constructor(scope: Construct, id: string, props?: CdkStackProps) {
    super(scope, id, props);

    const api = new Apigateway.RestApi(this, "app-apigateway", {
      restApiName: "GATE",
      deployOptions: {
        stageName: "dev",
      },
      defaultCorsPreflightOptions: {
        allowOrigins: ["*"],
        allowMethods: Apigateway.Cors.ALL_METHODS,
        allowHeaders: ["Content-Type"],
      },
    });

    const ingressLambda = new Lambda.Function(this, "app-lambda", {
      functionName: "INGRESS",
      runtime: Lambda.Runtime.NODEJS_22_X,
      handler: "index.handler",
      code: Lambda.Code.fromAsset(this.ingressLambdaPatch),
      environment: {
        ...(props?.isLocal && {
          LOCALSTACK: "true",
        }),
      },
    });

    const IngressResource = api.root;
    IngressResource.addMethod(
      "POST",
      new Apigateway.LambdaIntegration(ingressLambda),
    );

    const dynamoTable = new Dynamo.Table(this, "app-dynamodb-table", {
      tableName: "orders",
      partitionKey: {
        name: "orderId",
        type: Dynamo.AttributeType.STRING,
      },
      sortKey: {
        name: "createdAt",
        type: Dynamo.AttributeType.STRING,
      },
      billingMode: Dynamo.BillingMode.PAY_PER_REQUEST,
    });

    dynamoTable.grantWriteData(ingressLambda);

    const DLQ = new SQS.Queue(this, "app-sqs-dlq-queue", {
      queueName: "dlq-queue",
    });

    const orderQueue = new SQS.Queue(this, "app-sqs-queue-order", {
      queueName: "order-queue",
      deadLetterQueue: {
        queue: DLQ,
        maxReceiveCount: 3,
      },
    });

    const eventBus = new Event.EventBus(this, "app-eventbus-order", {
      eventBusName: "order-bus",
    });

    eventBus.grantPutEventsTo(ingressLambda);

    const rule = new Event.Rule(this, "app-eventbridge-rule-ordercreated", {
      ruleName: "order-ruler",
      eventPattern: {
        source: ["order.service"],
        detailType: ["OrderCreated"],
      },
      eventBus: eventBus,
    });

    rule.addTarget(new Target.SqsQueue(orderQueue));

    const workerLambda = new Lambda.Function(this, "app-lambda-worker", {
      functionName: "worker-lambda",
      runtime: Lambda.Runtime.NODEJS_22_X,
      handler: "index.handler",
      code: Lambda.Code.fromAsset(this.workerLambdaPatch),
      environment: {
        ...(props?.isLocal && {
          LOCALSTACK: "true",
        }),
      },
    });

    orderQueue.grantConsumeMessages(workerLambda);

    workerLambda.addEventSource(
      new LambdaEventSources.SqsEventSource(orderQueue, {
        batchSize: 5,
      }),
    );

    dynamoTable.grantReadWriteData(workerLambda);

    const webhookUrl = cdk.Fn.join("", [
      "http://",
      props?.loadBalancerDnsName || "host.docker.internal:3000",
      ":4566/webhook",
    ]);

    console.log("webhookUrl:", webhookUrl);

    props!.snsTopic.addSubscription(
      new SUBSCRIPTION.UrlSubscription(
        "http://host.docker.internal:3000/webhook",
      ),
    );

    props!.snsTopic.addSubscription(
      new SUBSCRIPTION.UrlSubscription(webhookUrl, {
        protocol: SNS.SubscriptionProtocol.HTTP,
      }),
    );
    
    const notificationLambda = new Lambda.Function(
      this,
      "app-lambda-notification",
      {
        functionName: "notification-lambda",
        runtime: Lambda.Runtime.NODEJS_22_X,
        handler: "index.handler",
        code: Lambda.Code.fromAsset(this.notificationLambdaPatch),
        environment: {
          ...(props?.isLocal && {
            LOCALSTACK: "true",
          }),
          TOPIC_ARN: props!.snsTopic.topicArn,
        },
      },
    );

    props!.snsTopic.grantPublish(notificationLambda);

    const eventBusNotification = new Event.EventBus(
      this,
      "app-eventbus-notification",
      {
        eventBusName: "notification-bus",
      },
    );

    eventBusNotification.grantPutEventsTo(workerLambda);

    const ruleNotification = new Event.Rule(
      this,
      "app-eventbridge-rule-notification",
      {
        ruleName: "notification-ruler",
        eventPattern: {
          source: ["notification.service"],
          detailType: ["Notification"],
        },
        eventBus: eventBusNotification,
      },
    );

    ruleNotification.addTarget(new Target.LambdaFunction(notificationLambda));
  }
}
