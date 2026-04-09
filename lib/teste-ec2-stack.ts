import { Stack, StackProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import * as EC2 from "aws-cdk-lib/aws-ec2";
import * as cdk from "aws-cdk-lib";

export class TesteEc2Stack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // EC2 mínima
    const vpc = EC2.Vpc.fromLookup(this, "DefaultVpc", {
      isDefault: true,
    });

    const instance = new EC2.Instance(this, "TestInstance", {
      vpc,
      instanceType: new EC2.InstanceType("t3.micro"),
      machineImage: EC2.MachineImage.genericLinux({
        'us-east-1': 'ami-07b643b5e45e'
      }),
      vpcSubnets: { subnetType: EC2.SubnetType.PUBLIC },
      associatePublicIpAddress: true, // permite acessar diretamente pelo host
    });

    // UserData: criar app Fastify simples
    instance.addUserData(
      `#!/bin/bash
      curl -fsSL https://rpm.nodesource.com/setup_18.x | bash -
      yum install -y nodejs
      mkdir /app
      cd /app
      echo "const fastify = require('fastify')();
      fastify.get('/health', async () => ({ status: 'ok' }));
      fastify.listen({ port: 3000, host: '0.0.0.0' });" > index.js
      node index.js &
      `,
    );

    new cdk.CfnOutput(this, "InstanceId", { value: instance.instanceId });
  }
}
