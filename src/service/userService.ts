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
  PutCommand,
  QueryCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const tableName = process.env.USERS_TABLE_NAME;

const createUser = async (input: CreateUserInput): Promise<User> => {
  if (!input.name || !input.email) {
    throw new Error("Name and email are required");
  }

  const newUser: User = {
    userId: ulid(),
    createdAt: new Date().toISOString(),
    status: UserStatus.Active,
    ...input,
  };

  const command = new PutCommand({
    TableName: tableName,
    Item: newUser,
    ConditionExpression: "attribute_not_exists(email)",
  });

  try {
    await docClient.send(command);
    return newUser;
  } catch (error: any) {
    if (error.name === "ConditionalCheckFailedException") {
      throw new Error("A user with this email already exists.");
    }
    console.error("Failed to create user:", error);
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
  };
  const expressionAttributeValues: Record<string, any> = { ":status": status };

  if (dateFrom && dateTo) {
    keyConditionExpression += " AND #createdAt BETWEEN :dateFrom AND :dateTo";
    expressionAttributeNames["#createdAt"] = "createdAt";
    expressionAttributeValues[":dateFrom"] = dateFrom;
    expressionAttributeValues[":dateTo"] = dateTo;
  }

  const filterExpressions = [];
  if (search) {
    filterExpressions.push(
      "(contains(#name, :search) OR contains(#email, :search))"
    );
    expressionAttributeNames["#name"] = "name";
    expressionAttributeNames["#email"] = "email";
    expressionAttributeValues[":search"] = search;
  }

  const command = new QueryCommand({
    TableName: tableName,
    IndexName: "status-createdAt-index",
    KeyConditionExpression: keyConditionExpression,
    FilterExpression: filterExpressions.length
      ? filterExpressions.join(" AND ")
      : undefined,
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

  const filterExpressions = [];
  const expressionAttributeNames: Record<string, string> = {};
  const expressionAttributeValues: Record<string, any> = {};

  if (search) {
    filterExpressions.push(
      "(contains(#name, :search) OR contains(#email, :search))"
    );
    expressionAttributeNames["#name"] = "name";
    expressionAttributeNames["#email"] = "email";
    expressionAttributeValues[":search"] = search;
  }

  if (dateFrom && dateTo) {
    filterExpressions.push("#createdAt BETWEEN :dateFrom AND :dateTo");
    expressionAttributeNames["#createdAt"] = "createdAt";
    expressionAttributeValues[":dateFrom"] = dateFrom;
    expressionAttributeValues[":dateTo"] = dateTo;
  }

  const command = new ScanCommand({
    TableName: tableName,
    FilterExpression: filterExpressions.length
      ? filterExpressions.join(" AND ")
      : undefined,
    ExpressionAttributeNames: Object.keys(expressionAttributeNames).length
      ? expressionAttributeNames
      : undefined,
    ExpressionAttributeValues: Object.keys(expressionAttributeValues).length
      ? expressionAttributeValues
      : undefined,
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
