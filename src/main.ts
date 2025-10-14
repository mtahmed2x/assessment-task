import { AppSyncResolverEvent, Context } from "aws-lambda";
import { CreateUserInput, GetUsersArgs } from "./types/userTypes";
import { userService } from "./service/userService";

export const handler = async (
  event: AppSyncResolverEvent<any>,
  _context: Context
) => {
  switch (event.info.fieldName) {
    case "createUser":
      return await userService.createUser(
        event.arguments.input as CreateUserInput
      );

    case "getUsers":
      return await userService.getUsers(event.arguments as GetUsersArgs);

    default:
      console.error(`Unknown field in event: ${event.info.fieldName}`);
      throw new Error(
        `Unknown field, unable to resolve ${event.info.fieldName}`
      );
  }
};
function getUsers(arg0: GetUsersArgs) {
  throw new Error("Function not implemented.");
}
