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
  const { status, search, limit = 5 } = args;
  let { nextToken, dateFrom, dateTo } = args;

  if (dateFrom) {
    dateFrom = `${dateFrom}T00:00:00.000Z`;
  }
  if (dateTo) {
    dateTo = `${dateTo}T23:59:59.999Z`;
  }

  const collectedUsers: User[] = [];
  let lastEvaluatedKey: Record<string, any> | undefined = nextToken
    ? JSON.parse(Buffer.from(nextToken, "base64").toString("utf8"))
    : undefined;

  const MAX_LOOPS = 10; // Safety break to prevent Lambda timeouts
  let loopCount = 0;

  // Keep fetching until we have enough users or run out of data
  while (collectedUsers.length < limit && loopCount < MAX_LOOPS) {
    loopCount++;
    const remainingLimit = limit - collectedUsers.length;

    const expressionAttributeNames: Record<string, string> = {
      "#userId": "userId",
    };
    const expressionAttributeValues: Record<string, any> = {
      ":emailPrefix": "EMAIL#",
    };
    const filterExpressions = ["NOT begins_with(#userId, :emailPrefix)"];

    // Common search and date filters
    if (search) {
      filterExpressions.push(
        "(contains(#name_search, :search) OR contains(#email, :search))"
      );
      expressionAttributeNames["#name_search"] = "name"; // Use a different alias if 'name' is a reserved word
      expressionAttributeNames["#email"] = "email";
      expressionAttributeValues[":search"] = search.toLowerCase();
    }

    let command: QueryCommand | ScanCommand;

    // --- Logic for choosing Query vs Scan ---
    if (status) {
      let keyConditionExpression = "#status = :status";
      expressionAttributeNames["#status"] = "status";
      expressionAttributeValues[":status"] = status;

      if (dateFrom && dateTo) {
        keyConditionExpression +=
          " AND #createdAt BETWEEN :dateFrom AND :dateTo";
        expressionAttributeNames["#createdAt"] = "createdAt";
        expressionAttributeValues[":dateFrom"] = dateFrom;
        expressionAttributeValues[":dateTo"] = dateTo;
      }

      command = new QueryCommand({
        TableName: tableName,
        IndexName: "status-createdAt-index",
        KeyConditionExpression: keyConditionExpression,
        FilterExpression: filterExpressions.join(" AND "),
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues,
        Limit: remainingLimit,
        ExclusiveStartKey: lastEvaluatedKey,
        ScanIndexForward: false,
      });
    } else {
      if (dateFrom && dateTo) {
        filterExpressions.push("#createdAt BETWEEN :dateFrom AND :dateTo");
        expressionAttributeNames["#createdAt"] = "createdAt";
        expressionAttributeValues[":dateFrom"] = dateFrom;
        expressionAttributeValues[":dateTo"] = dateTo;
      }
      command = new ScanCommand({
        TableName: tableName,
        FilterExpression: filterExpressions.join(" AND "),
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues,
        Limit: remainingLimit,
        ExclusiveStartKey: lastEvaluatedKey,
      });
    }

    const { Items, LastEvaluatedKey } = await docClient.send(command);

    if (Items) {
      collectedUsers.push(...(Items as User[]));
    }

    lastEvaluatedKey = LastEvaluatedKey;

    if (!LastEvaluatedKey) {
      break;
    }
  }

  return {
    users: collectedUsers,
    nextToken: lastEvaluatedKey
      ? Buffer.from(JSON.stringify(lastEvaluatedKey)).toString("base64")
      : null,
  };
};

export const userService = {
  createUser,
  getUsers,
};
