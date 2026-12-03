import { Type, type Static } from '@sinclair/typebox';

export const UpdateStatusSchema = Type.Object(
  {
    enabled: Type.Boolean(),
    distribution: Type.Union([Type.Literal('docker'), Type.Literal('source')]),
    repository: Type.Union([Type.String(), Type.Null()]),
    channel: Type.Union([Type.Literal('stable'), Type.Literal('preview')]),
    currentVersion: Type.String(),
    latestVersion: Type.Union([Type.String(), Type.Null()]),
    releaseUrl: Type.Union([Type.String(), Type.Null()]),
    image: Type.Union([Type.String(), Type.Null()]),
    updateAvailable: Type.Boolean(),
    checkedAt: Type.Union([Type.String(), Type.Null()]),
    checking: Type.Boolean(),
    checkFailed: Type.Boolean(),
    retryAfterSeconds: Type.Integer({ minimum: 0 }),
    state: Type.Union(
      (
        [
          'disabled',
          'unconfigured',
          'unchecked',
          'current',
          'available',
          'publishing',
          'no-release',
          'error',
        ] as const
      ).map((v) => Type.Literal(v)),
    ),
  },
  { additionalProperties: false },
);
export type UpdateStatus = Static<typeof UpdateStatusSchema>;
