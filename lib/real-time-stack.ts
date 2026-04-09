import { Stack, StackProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import * as cdk from "aws-cdk-lib/core";
import * as EC2 from "aws-cdk-lib/aws-ec2";
import * as ELBV2 from "aws-cdk-lib/aws-elasticloadbalancingv2";
import * as AUTOSCALING from "aws-cdk-lib/aws-autoscaling";
import * as IAM from "aws-cdk-lib/aws-iam";
import * as SNS from "aws-cdk-lib/aws-sns";
import * as SQS from "aws-cdk-lib/aws-sqs";
import * as SUBSCRIPTION from "aws-cdk-lib/aws-sns-subscriptions";
import { setupForLocalDevelopmentRealTimeStack } from "./utils/setup-for-local-development-real-time-stack";
import { setupForProductionRealTimeStack } from "./utils/setup-for-production-real-time-stack";

interface RealTimeStackProps extends StackProps {
  isLocal: boolean;
}

export class RealTimeStack extends Stack {
  public readonly loadBalancerDnsName: string;
  public readonly snsTopic: SNS.Topic

  constructor(scope: Construct, id: string, props?: RealTimeStackProps) {
    super(scope, id, props);

    this.snsTopic = new SNS.Topic(
      this,
      "app-sns-topic-notification",
      {
        topicName: "notification-topic",
      },
    );

    // Cria a VPC

    const vpc = new EC2.Vpc(this, "app-real-time-vpc", {
      vpcName: "app-real-time-vpc",
      maxAzs: 2,
    });

    // Cria o Security Group para as instâncias

    const sg = new EC2.SecurityGroup(this, "app-real-time-sg", {
      securityGroupName: "app-real-time-sg",
      vpc,
      allowAllOutbound: true,
    });

    // Seta regra de entrada para a porta 3000 (Server Send Events)

    sg.addIngressRule(
      EC2.Peer.anyIpv4(),
      EC2.Port.tcp(3000),
      "SERVER SSE PORT",
    );

    // Cria o Application Load Balancer

    const alb = new ELBV2.ApplicationLoadBalancer(this, "app-real-time-alb", {
      loadBalancerName: "app-real-time-alb",
      vpc,
      internetFacing: true,
      idleTimeout: cdk.Duration.seconds(40000)
    });

    // Cria o Listener, dizendo que ele vai escutar na porta 80 (HTTP)

    const listener = alb.addListener("app-real-time-listener", {
      port: 80,
      open: true,
    });

    if (!props?.isLocal) {
      console.log("Setting up for production...");
      setupForProductionRealTimeStack(
        this,
        vpc,
        sg,
        AUTOSCALING,
        EC2,
        ELBV2,
        alb,
        listener,
        IAM,
        cdk,
      );

      new cdk.CfnOutput(this, "LoadBalancerDNS", {
        value: alb.loadBalancerDnsName,
      });
      return;
    }

    console.log("Setting up for local development...");
    const { InstanceA: instanceA,  InstanceB: instanceB } = setupForLocalDevelopmentRealTimeStack(
      this,
      vpc,
      sg,
      EC2,
      alb,
      listener,
      IAM,
      cdk,
    );

    const queue_realtime_instance_a = new SQS.Queue(this, 'app-sqs-instance-a', {
      queueName: 'realtime-instance-a',
      visibilityTimeout: cdk.Duration.seconds(60),
      retentionPeriod: cdk.Duration.days(4),
    })

    const queue_realtime_instance_b = new SQS.Queue(this, 'app-sqs-instance-b', {
      queueName: 'realtime-instance-b',
      visibilityTimeout: cdk.Duration.seconds(60),
      retentionPeriod: cdk.Duration.days(4),
    })


    instanceA.addUserData(
      `echo "SQS_QUEUE_NAME=${queue_realtime_instance_a.queueName}" >> /real_time_notification_server/.env`,
      `echo "AWS_REGION=${this.region}" >> /real_time_notification_server/.env`,
      `echo "ENDPOINT=http://host.docker.internal:4566" >> /real_time_notification_server/.env`,
      'pm2-runtime start ecosystem.config.cjs --env "development"'
    );

    instanceB.addUserData(
      `echo "SQS_QUEUE_NAME=${queue_realtime_instance_b.queueName}" >> /real_time_notification_server/.env`,
      `echo "AWS_REGION=${this.region}" >> /real_time_notification_server/.env`,
      `echo "ENDPOINT=http://host.docker.internal:4566" >> /real_time_notification_server/.env`,
      'pm2-runtime start ecosystem.config.cjs --env "development"'
    );

    queue_realtime_instance_a.grantConsumeMessages(instanceA.role)
    queue_realtime_instance_b.grantConsumeMessages(instanceB.role)

    this.snsTopic.addSubscription(
      new SUBSCRIPTION.SqsSubscription(queue_realtime_instance_a)
    )

    this.snsTopic.addSubscription(
      new SUBSCRIPTION.SqsSubscription(queue_realtime_instance_b)
    )

    this.snsTopic.grantPublish(instanceA.role)
    this.snsTopic.grantPublish(instanceB.role)

    this.loadBalancerDnsName = alb.loadBalancerDnsName;

    new cdk.CfnOutput(this, "LoadBalancerDNS", {
      value: alb.loadBalancerDnsName,
    });
    return;
  }
}
