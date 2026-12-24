// Local replacement for the space SDK's actionFields macro.
//
// The artifact spread field props from its action input schemas onto
// form controls (name, required, min/max length, min/max value). This
// reads the same zod schemas at runtime and produces the same props,
// so the forms in App.tsx work unchanged.
//
// Zod 4 changed the schema internals (def.type instead of
// _def.typeName, limits in _zod.bag). Reading only the Zod 3 shape
// made every field look required in the accessibility tree,
// including optional email, document number and logo letters. Both
// shapes are read here so optional fields stay optional.

import { z } from "zod";

type FieldProps = Record<string, any>;
type AnySchema = z.ZodTypeAny & Record<string, any>;

function defOf(schema: AnySchema): Record<string, any> {
  return schema?._zod?.def ?? schema?._def ?? {};
}

function typeOf(schema: AnySchema): string {
  const def = defOf(schema);
  if (typeof def.type === "string") return def.type;
  const legacy: Record<string, string> = {
    ZodDefault: "default",
    ZodOptional: "optional",
    ZodNullable: "nullable",
    ZodString: "string",
    ZodNumber: "number",
    ZodObject: "object",
    ZodArray: "array",
  };
  return legacy[def.typeName as string] ?? "";
}

function unwrap(
  schema: z.ZodTypeAny,
): { inner: AnySchema; required: boolean } {
  let current = schema as AnySchema;
  let required = true;
  for (;;) {
    const type = typeOf(current);
    if (type === "default" || type === "optional") {
      required = false;
      current = defOf(current).innerType as AnySchema;
      continue;
    }
    if (type === "nullable") {
      current = defOf(current).innerType as AnySchema;
      continue;
    }
    break;
  }
  return { inner: current, required };
}

function fieldProps(name: string, schema: z.ZodTypeAny): FieldProps {
  const { inner, required } = unwrap(schema);
  const props: FieldProps = { name };
  // Explicit semantics for assistive technology: required fields say
  // so, optional fields say they are not required, so no screen
  // reader or browser treats an optional field as required.
  props["aria-required"] = required;
  props.required = required;
  const type = typeOf(inner);
  const bag: Record<string, any> = inner?._zod?.bag ?? {};
  if (type === "string") {
    const min = inner.minLength ?? bag.minimum;
    const max = inner.maxLength ?? bag.maximum;
    if (typeof min === "number") props.minLength = min;
    if (typeof max === "number") props.maxLength = max;
    const patterns = bag.patterns ? [...bag.patterns] : [];
    if (patterns[0] instanceof RegExp) props.pattern = patterns[0].source;
  } else if (type === "number") {
    if (typeof bag.minimum === "number") props.min = bag.minimum;
    if (typeof bag.maximum === "number") props.max = bag.maximum;
  }
  // Zod 3 fallback checks.
  const checks = defOf(inner).checks as
    | { kind: string; value?: number | RegExp }[]
    | undefined;
  if (checks) {
    for (const check of checks) {
      if (check.kind === "min" && typeof check.value === "number") {
        if (type === "string") props.minLength = check.value;
        else props.min = check.value;
      }
      if (check.kind === "max" && typeof check.value === "number") {
        if (type === "string") props.maxLength = check.value;
        else props.max = check.value;
      }
      if (check.kind === "regex" && check.value instanceof RegExp) {
        props.pattern = check.value.source;
      }
    }
  }
  // Object fields, and arrays of objects, expose their item fields
  // too, so a form can spread e.g. checklist.label and
  // checklist.greenRule the way the builder form does.
  const nested = nestedFields(inner);
  if (nested) Object.assign(props, nested);
  return props;
}

/** Field props for the members of an object schema, or for the items
    of an array of objects. Null for plain scalar fields. */
function nestedFields(
  inner: AnySchema,
): Record<string, FieldProps> | null {
  let objectShape: Record<string, z.ZodTypeAny> | null = null;
  if (typeOf(inner) === "object" && inner.shape) {
    objectShape = inner.shape as Record<string, z.ZodTypeAny>;
  } else if (typeOf(inner) === "array") {
    const element = (inner.element ?? defOf(inner).element) as
      | z.ZodTypeAny
      | undefined;
    if (element) {
      const { inner: elemInner } = unwrap(element);
      if (typeOf(elemInner) === "object" && elemInner.shape) {
        objectShape = elemInner.shape as Record<string, z.ZodTypeAny>;
      }
    }
  }
  if (!objectShape) return null;
  const out: Record<string, FieldProps> = {};
  for (const [key, fieldSchema] of Object.entries(objectShape)) {
    out[key] = fieldProps(key, fieldSchema);
  }
  return out;
}

export function actionFields(
  actions: Record<string, unknown>,
): Record<string, Record<string, FieldProps>> {
  const out: Record<string, Record<string, FieldProps>> = {};
  for (const [actionName, fn] of Object.entries(actions)) {
    const fields: Record<string, FieldProps> = {};
    const request = (fn as { request?: AnySchema }).request;
    if (request) {
      const { inner } = unwrap(request);
      const shape = (request.shape ?? inner.shape) as
        | Record<string, z.ZodTypeAny>
        | undefined;
      if (shape) {
        for (const [key, fieldSchema] of Object.entries(shape)) {
          fields[key] = fieldProps(key, fieldSchema);
        }
      }
    }
    out[actionName] = fields;
  }
  return out;
}
