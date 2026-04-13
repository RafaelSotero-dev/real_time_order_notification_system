#!/usr/bin/env node
import * as dotenv from "dotenv";
import * as cdk from "aws-cdk-lib/core";
import { MainStack } from "../lib/main-stack";
import { RealTimeStack } from "../lib/real-time-stack";

dotenv.config();

const isLocal = process.env.ISLOCAL === "true" || false;

const app = new cdk.App();

const realTimeStack = new RealTimeStack(app, "RealTimeStack", {
  isLocal,
});

const mainStack = new MainStack(app, "MainStack", {
  isLocal,
  loadBalancerDnsName: realTimeStack.loadBalancerDnsName,
  snsTopic: realTimeStack.snsTopic,
});

mainStack.addDependency(realTimeStack);
