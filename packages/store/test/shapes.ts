import { z } from "zod";

/** A shape as the database checks it. Ids and dates are only text there: the device looks at those, and their patterns are longer than the rest together. */
export function forDatabase(shape: z.ZodType): unknown {
  const { $schema: _s, ...out } = z.toJSONSchema(shape, { override: ({ jsonSchema: j }) => { if (j.format) { delete j.format; delete j.pattern; j.maxLength = 40; } } }) as Record<string, unknown>;
  return out;
}
