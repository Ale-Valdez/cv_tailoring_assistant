import type { NextFunction, Request, Response } from "express";

import { updateApplicationRequestSchema } from "@cv-tailor/contracts";

import type { AppServices } from "../compose.ts";

export function listAllApplications(services: AppServices) {
  return async (_request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      response.json(await services.listApplications());
    } catch (error) {
      next(error);
    }
  };
}

export function loadJobApplication(services: AppServices) {
  return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      response.json(await services.loadApplication(pathParam(request.params.id)));
    } catch (error) {
      next(error);
    }
  };
}

export function updateJobApplication(services: AppServices) {
  return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = updateApplicationRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({
          code: "invalid_application",
          message: "Los datos de la postulación no son válidos.",
        });
        return;
      }
      response.json(await services.updateApplication(pathParam(request.params.id), parsed.data));
    } catch (error) {
      next(error);
    }
  };
}

// Elimina la oferta, su postulación, su propuesta y sus PDF (ADR-033). Irreversible.
export function deleteJob(services: AppServices) {
  return async (request: Request, response: Response, next: NextFunction): Promise<void> => {
    try {
      await services.deleteApplication(pathParam(request.params.id));
      response.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}

function pathParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
}
