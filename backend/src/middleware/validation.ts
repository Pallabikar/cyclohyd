import { Request, Response, NextFunction } from "express";
import { AnyZodObject, ZodError } from "zod";
import { AppError } from "./errorHandler";

/**
 * Request validation middleware factory using Zod.
 * Validates request body, query, and parameters against the provided schema.
 */
export const validate = (schema: AnyZodObject) => {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });

      // Update request with parsed/typed data
      req.body = parsed.body;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      req.query = parsed.query as any;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      req.params = parsed.params as any;

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const message = error.errors
          .map((err) => `${err.path.join(".")}: ${err.message}`)
          .join(", ");
        next(new AppError(`Validation Error: ${message}`, 400));
      } else {
        next(error);
      }
    }
  };
};
