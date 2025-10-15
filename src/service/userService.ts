import { ulid } from "ulid";
import {
  CreateUserInput,
  GetUsersArgs,
  GetUsersResponse,
  User,
  UserStatus,
} from "../types/userTypes";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const tableName = process.env.USERS_TABLE_NAME;

const createUser = async (input: CreateUserInput): Promise<User> => {
  if (!input.name || !input.email) {
    throw new Error("Name and email are required");
  }

  const newId = ulid();
  const userEmail = input.email.toLowerCase();

  const newUser: User = {
    userId: newId,
    createdAt: new Date().toISOString(),
    status: input.status || UserStatus.Active,
    name: input.name,
    email: userEmail,
  };

  const command = new TransactWriteCommand({
    TransactItems: [
      {
        Put: {
          TableName: tableName,
          Item: newUser,
        },
      },
      {
        Put: {
          TableName: tableName,
          Item: {
            userId: `EMAIL#${userEmail}`,
            ownerId: newId,
          },
          ConditionExpression: "attribute_not_exists(userId)",
        },
      },
    ],
  });

  try {
    await docClient.send(command);
    return newUser;
  } catch (error: any) {
    if (
      error.name === "TransactionCanceledException" &&
      error.message.includes("ConditionalCheckFailed")
    ) {
      throw new Error("A user with this email already exists.");
    }
    console.error("Failed to create user transaction:", error);
    throw new Error("Could not create user: " + error.message);
  }
};

const getUsers = async (args: GetUsersArgs): Promise<GetUsersResponse> => {
  if (args.status) {
    return queryByStatus(args);
  } else {
    return scanAllUsers(args);
  }
};

const queryByStatus = async (args: GetUsersArgs): Promise<GetUsersResponse> => {
  const { status, search, dateFrom, dateTo, limit = 10, nextToken } = args;

  let keyConditionExpression = "#status = :status";
  const expressionAttributeNames: Record<string, string> = {
    "#status": "status",
    "#userId": "userId",
  };
  const expressionAttributeValues: Record<string, any> = {
    ":status": status,
    ":emailPrefix": "EMAIL#",
  };

  if (dateFrom && dateTo) {
    keyConditionExpression += " AND #createdAt BETWEEN :dateFrom AND :dateTo";
    expressionAttributeNames["#createdAt"] = "createdAt";
    expressionAttributeValues[":dateFrom"] = dateFrom;
    expressionAttributeValues[":dateTo"] = dateTo;
  }

  const filterExpressions = ["NOT begins_with(#userId, :emailPrefix)"];
  if (search) {
    filterExpressions.push(
      "(contains(#search_name, :search) OR contains(#email, :search))"
    );
    expressionAttributeNames["#search_name"] = "search_name";
    expressionAttributeNames["#email"] = "email";
    expressionAttributeValues[":search"] = search.toLowerCase();
  }

  const command = new QueryCommand({
    TableName: tableName,
    IndexName: "status-createdAt-index",
    KeyConditionExpression: keyConditionExpression,
    FilterExpression: filterExpressions.join(" AND "),
    ExpressionAttributeNames: expressionAttributeNames,
    ExpressionAttributeValues: expressionAttributeValues,
    Limit: limit,
    ExclusiveStartKey: nextToken
      ? JSON.parse(Buffer.from(nextToken, "base64").toString("utf8"))
      : undefined,
    ScanIndexForward: false,
  });

  const { Items, LastEvaluatedKey } = await docClient.send(command);

  return {
    users: (Items as User[]) || [],
    nextToken: LastEvaluatedKey
      ? Buffer.from(JSON.stringify(LastEvaluatedKey)).toString("base64")
      : null,
  };
};

const scanAllUsers = async (args: GetUsersArgs): Promise<GetUsersResponse> => {
  const { search, dateFrom, dateTo, limit = 10, nextToken } = args;

  const filterExpressions = ["NOT begins_with(#userId, :emailPrefix)"];
  const expressionAttributeNames: Record<string, string> = {
    "#userId": "userId",
  };
  const expressionAttributeValues: Record<string, any> = {
    ":emailPrefix": "EMAIL#",
  };

  if (search) {
    filterExpressions.push(
      "(contains(#search_name, :search) OR contains(#email, :search))"
    );
    expressionAttributeNames["#search_name"] = "search_name";
    expressionAttributeNames["#email"] = "email";
    expressionAttributeValues[":search"] = search.toLowerCase();
  }

  if (dateFrom && dateTo) {
    filterExpressions.push("#createdAt BETWEEN :dateFrom AND :dateTo");
    expressionAttributeNames["#createdAt"] = "createdAt";
    expressionAttributeValues[":dateFrom"] = dateFrom;
    expressionAttributeValues[":dateTo"] = dateTo;
  }

  const command = new ScanCommand({
    TableName: tableName,
    FilterExpression: filterExpressions.join(" AND "),
    ExpressionAttributeNames: expressionAttributeNames,
    ExpressionAttributeValues: expressionAttributeValues,
    Limit: limit,
    ExclusiveStartKey: nextToken
      ? JSON.parse(Buffer.from(nextToken, "base64").toString("utf8"))
      : undefined,
  });

  const { Items, LastEvaluatedKey } = await docClient.send(command);

  return {
    users: (Items as User[]) || [],
    nextToken: LastEvaluatedKey
      ? Buffer.from(JSON.stringify(LastEvaluatedKey)).toString("base64")
      : null,
  };
};

export const userService = {
  createUser,
  getUsers,
};
