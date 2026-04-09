import * as CDKModule from "aws-cdk-lib/core";
import * as EC2Module from "aws-cdk-lib/aws-ec2";
import * as ELBV2Module from "aws-cdk-lib/aws-elasticloadbalancingv2";
import * as IAMModule from "aws-cdk-lib/aws-iam";
import { userDataScript } from "./user-data";
import * as AUTOSCALINGModule from "aws-cdk-lib/aws-autoscaling";

export const setupForProductionRealTimeStack = (
  stack: CDKModule.Stack,
  vpc: EC2Module.Vpc,
  sg: EC2Module.SecurityGroup,
  AUTOSCALING: typeof AUTOSCALINGModule,
  EC2: typeof EC2Module,
  ELBV2: typeof ELBV2Module,
  alb: ELBV2Module.ApplicationLoadBalancer,
  listener: ELBV2Module.ApplicationListener,
  IAM: typeof IAMModule,
  cdk: typeof CDKModule,
) => {
  const autoScalingGroup = new AUTOSCALING.AutoScalingGroup(
    stack,
    "app-real-time-asg",
    {
      autoScalingGroupName: "app-real-time-asg",
      vpc,
      vpcSubnets: {
        subnetType: EC2.SubnetType.PUBLIC,
      },
      associatePublicIpAddress: true,
      minCapacity: 2,
      maxCapacity: 4,
      desiredCapacity: 2,
      instanceType: new EC2.InstanceType("t3.micro"),
      machineImage: EC2.MachineImage.latestAmazonLinux2(),
      securityGroup: sg,
    },
  );

  autoScalingGroup.role.addManagedPolicy(
    IAM.ManagedPolicy.fromAwsManagedPolicyName("CloudWatchAgentServerPolicy"),
  );

  autoScalingGroup.addUserData(userDataScript(false));

  alb.connections.allowTo(
    autoScalingGroup,
    EC2.Port.tcp(3000),
    "Allow ALB to connect to ASG instances",
  );

  listener.addTargets("app-real-time-targets", {
    targetGroupName: "app-real-time-targets",
    port: 3000,
    protocol:
      listener.port === 80
        ? ELBV2.ApplicationProtocol.HTTP
        : ELBV2.ApplicationProtocol.HTTPS,
    targets: [autoScalingGroup],
    healthCheck: {
      path: "/health",
      port: "3000",
    },
  });
};
