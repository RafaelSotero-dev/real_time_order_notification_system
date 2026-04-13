# Real-Time Order Notification System

## Arquitetura Visual
![architecture](./SCHEMA-POC.png)

Sistema distribuído de processamento de pedidos com **notificação em tempo real via SSE (Server-Sent Events)**, construído com **AWS CDK**, **Node.js**, **Fastify**, **SNS**, **SQS**, **EventBridge**, **DynamoDB**, **EC2**, **ALB** e **LocalStack**.

O projeto simula uma arquitetura orientada a eventos para processamento assíncrono de pedidos, com atualização de status em tempo real para o cliente.

---

## Objetivo do projeto

O principal objetivo deste projeto é demonstrar uma arquitetura distribuída capaz de:

- processar pedidos de forma assíncrona
- atualizar status em tempo real
- escalar horizontalmente
- desacoplar processamento e notificação
- automatizar completamente o provisionamento

---

## Arquitetura

O sistema foi projetado em dois fluxos principais:

- **pipeline de processamento do pedido**
- **pipeline de notificação em tempo real**

---

## Fluxo completo do sistema

```text
Usuário
 → API Gateway
 → Lambda Ingress
 → DynamoDB (CREATED)
 → EventBridge (order-bus)
 → SQS (order-queue)
 → Lambda Process
 → DynamoDB (PROCESSING)
 → EventBridge (notification-bus)
 → Processamento real do pedido
 → DynamoDB (DONE)
 → EventBridge (notification-bus)
 → Lambda Notification
 → SNS Topic
 → SQS por instância
 → EC2 Worker
 → SSE Client
```

---

## Fluxo detalhado

### 1. Criação do pedido

O usuário envia a requisição para a API.

A **Lambda Ingress**:

- persiste o pedido no DynamoDB
- define status inicial como `CREATED`
- publica evento no `order-bus`

---

### 2. Processamento assíncrono

O evento é consumido pela fila:

```text
order-queue
```

A **Lambda Process** executa:

1. atualiza status para `PROCESSING`
2. publica evento de atualização
3. executa a regra de negócio  
   (ex.: gateway de pagamento)
4. atualiza status para `DONE`
5. publica novo evento

---

### 3. Notificação

Os eventos são enviados para:

```text
notification-bus
```

Depois seguem para:

```text
Lambda Notification → SNS Topic
```

---

### 4. Fan-out para múltiplas instâncias

O SNS distribui a mensagem para múltiplas filas:

```text
SNS Topic
 ├── instance-a-queue
 └── instance-b-queue
```

Cada instância EC2 consome sua própria fila.

---

### 5. Entrega em tempo real

Cada instância envia a atualização para seus clientes conectados via SSE.

```text
EC2 Worker → SSE Client
```

---

## Problema resolvido

A arquitetura foi criada para resolver um problema comum em sistemas com múltiplas instâncias atrás de ALB.

### Problema anterior

```text
SNS → ALB → EC2
```

Problema:

o ALB pode encaminhar a requisição para uma instância diferente daquela que mantém a conexão SSE do usuário.

---

### Solução adotada

```text
SNS → SQS por instância → EC2 → SSE
```

Benefícios:

- entrega correta para todas as instâncias
- independência do ALB
- escalabilidade horizontal
- maior tolerância a falhas

---

## Tecnologias utilizadas

- **AWS CDK**
- **TypeScript**
- **Node.js**
- **Fastify**
- **AWS Lambda**
- **Amazon SQS**
- **Amazon SNS**
- **Amazon EventBridge**
- **Amazon DynamoDB**
- **Amazon EC2**
- **Application Load Balancer**
- **Server-Sent Events (SSE)**
- **LocalStack**
- **Docker**
- **PM2**

---

## Pré-requisitos

Antes de executar o projeto, tenha instalado:

### Obrigatório

- **Node.js**
- **AWS CDK**

### Para execução local

- **Docker**
- **LocalStack**
- **cdklocal**

---

## Como executar o projeto

Toda a infraestrutura e inicialização dos serviços são automatizadas.

O usuário **não precisa executar manualmente**:

- servidor SSE
- workers SQS
- instalação de dependências nas EC2
- bootstrap das instâncias
- configuração manual de filas, tópicos e load balancer

Tudo é provisionado automaticamente pelo CDK.

---

## Deploy

### Primeira execução

```bash
cdk bootstrap
```

---

### Deploy das stacks

```bash
cdk deploy MainStack RealTimeStack
```

---

### Ambiente local com LocalStack
```bash
 EXTRA_CORS_ALLOWED_ORIGINS=<FRONTEND-ORIGIN> EC2_VM_MANAGER=docker EC2_DOCKER_INIT=1 DEBUG=1 localstack start
```

```bash
cdklocal bootstrap
```

```bash
cdklocal deploy MainStack RealTimeStack
```

---

## O que é provisionado automaticamente

Após o deploy, o sistema sobe automaticamente:

- API Gateway
- Lambdas
- EventBridge
- DynamoDB
- SQS
- SNS
- ALB
- EC2 instances
- SSE server
- workers SQS
- dependências Node.js
- startup scripts

---

## Única configuração manual

A única etapa manual para testes é alterar a URL no arquivo:

```text
index.html
```

Ajuste a URL utilizada para iniciar a criação do pedido.

Exemplo:

```javascript
const API_URL = 'http://SEU-ENDPOINT/orders'
```

---

## Teste do fluxo

Após o deploy:

1. alterar a URL no `index.html`
2. abrir o arquivo no navegador
3. iniciar criação do pedido
4. acompanhar atualização em tempo real via SSE

---

## Objetivos técnicos demonstrados

Este projeto demonstra conhecimento em:

- arquitetura distribuída
- event-driven architecture
- real-time communication
- infraestrutura como código
- automação de deploy
- escalabilidade horizontal
- processamento assíncrono

---

## Melhorias futuras

- Dead Letter Queue (DLQ)
- retry policy
- observabilidade com CloudWatch
- tracing distribuído
- autenticação SSE
- autoscaling EC2
- health checks avançados

---

## Autor

Desenvolvido por **Rafael Sotero**