# Serverless GraphQL User API on AWS

This project is a minimal GraphQL API built on a serverless AWS stack. It provides functionalities to create and query user records with support for advanced filtering, searching, and pagination.

The entire infrastructure is defined using the **AWS Cloud Development Kit (CDK)** for automated, repeatable deployments.

---

## 🎯 Core Features

### Mutation: `createUser`

- Creates a new user with a `name`, `email`, and optional `status`.
- Automatically generates a unique `userId` (ULID) and a `createdAt` timestamp.
- **Guarantees email uniqueness:** The API rejects any attempt to create a user with an existing email.

### Query: `getUsers`

- **Search:** Case-insensitive substring search on user `name` and `email`.
- **Filtering:** Filter users by `status` (`ACTIVE`, `INACTIVE`, `SUSPENDED`).
- **Date Range:** Filter by a `createdAt` range (`dateFrom`, `dateTo`).
- **Pagination:** Supports `limit` and `nextToken` for large result sets.
- **Sorting:** Results are returned with the newest users first (`createdAt` descending).

---

## 🧱 Tech Stack

- **Language:** TypeScript
- **API Layer:** AWS AppSync (GraphQL)
- **Business Logic:** AWS Lambda (Node.js 20.x runtime)
- **Database:** Amazon DynamoDB
- **Infrastructure as Code:** AWS CDK v2

---

## ✅ Prerequisites

Before starting, ensure you have the following installed and configured:

1. **Node.js:** v18.x or v20.x

2. **AWS CLI:** [Installation Guide](https://docs.aws.amazon.com/cli/latest/userguide/cli-chap-getting-started.html)

3. **AWS CDK Toolkit:**

   ```bash
   npm install -g aws-cdk
   ```

4. **AWS Credentials:** Configure your credentials:

   ```bash
   aws configure
   ```

---

## 🚀 Setup and Deployment

### 1. Clone the Repository

```bash
git clone https://github.com:mtahmed2x/assessment-task
cd assessment-task
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Deploy the Stack

This will synthesize and deploy all AWS resources (AppSync API, DynamoDB Table, Lambda Function).

```bash
cdk deploy
```

After deployment, note down the `GraphQLAPIURL` and `GraphQLAPIKey` values printed in your terminal.

---

## 🧪 Testing the API

### Using AWS AppSync Console

1. Go to **AWS AppSync Console** in your AWS account.
2. Select the API named **`user-apis`**.
3. Open the **Queries** tab.
4. Add your API key in the HTTP headers section:

```json
{
  "x-api-key": "PASTE_YOUR_GraphQLAPIKey_HERE"
}
```

You can now execute the following queries and mutations:

---

### 🧩 Step 1: Create Users (Mutations)

**Create an ACTIVE user:**

```graphql
mutation CreateUserJane {
  createUser(
    input: { name: "Jane Doe", email: "jane.doe@example.com", status: ACTIVE }
  ) {
    userId
    name
    email
    status
    createdAt
  }
}
```

**Create an INACTIVE user:**

```graphql
mutation CreateUserJohn {
  createUser(
    input: {
      name: "John Smith"
      email: "john.smith@example.com"
      status: INACTIVE
    }
  ) {
    userId
    name
  }
}
```

**Test Email Uniqueness (Should Fail):**

```graphql
mutation AttemptDuplicateEmail {
  createUser(input: { name: "Another Jane", email: "jane.doe@example.com" }) {
    userId
  }
}
```

---

### 🔍 Step 2: Query Users

**1. Basic Fetch (Newest First):**

```graphql
query GetAllUsers {
  getUsers(limit: 10) {
    users {
      name
      createdAt
    }
    nextToken
  }
}
```

**2. Filter by Status:**

```graphql
query GetActiveUsers {
  getUsers(status: ACTIVE) {
    users {
      name
      status
    }
  }
}
```

**3. Search by Name (Substring):**

```graphql
query SearchByName {
  getUsers(search: "smith") {
    users {
      name
      email
    }
  }
}
```

**4. Filter by Date Range:**  
_(Adjust the date values to match your user data)_

```graphql
query GetUsersByDate {
  getUsers(status: ACTIVE, dateFrom: "2025-10-15", dateTo: "2025-10-15") {
    users {
      name
      createdAt
    }
  }
}
```

**5. Test Pagination:**  
_Get first page:_

```graphql
query GetFirstPage {
  getUsers(limit: 1) {
    users {
      name
    }
    nextToken
  }
}
```

_Then use the returned `nextToken` to fetch the next page:_

```graphql
query GetSecondPage {
  getUsers(limit: 1, nextToken: "PASTE_YOUR_TOKEN_HERE") {
    users {
      name
    }
    nextToken
  }
}
```

---

## 🏛️ Infrastructure Overview

Running `cdk deploy` provisions:

- **AWS AppSync API:** Managed GraphQL endpoint with API key authentication.
- **Amazon DynamoDB Table (`users-db`):**
  - Stores user data and ensures email uniqueness.
  - **GSI:** `status-createdAt-index` enables efficient filtering and sorting.
- **AWS Lambda Function:** Node.js 20.x handler for all GraphQL operations.
- **IAM Roles & Policies:** Secure permissions between AppSync, Lambda, and DynamoDB.

---

## 🧹 Cleanup

To remove all AWS resources created by this project:

```bash
cdk destroy
```
