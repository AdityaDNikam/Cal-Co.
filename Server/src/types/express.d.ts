export {};

declare global {
  // Merges our custom fields into Express's existing `Request` interface
  namespace Express {
    interface Request {
      // Optional (`?`) because public routes (like /login) won't have `userId` set
      userId?: string;
    }
  }
}