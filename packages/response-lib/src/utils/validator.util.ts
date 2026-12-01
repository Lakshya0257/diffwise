export function checkValueExistsInEnum(value: unknown, enumObject: object): boolean {
  if (isEmpty(value) || isEmpty(enumObject)) {
    throw new Error(`validation failed value : ${String(value)}`);
  }
  return Object.values(enumObject).includes(value);
}

export function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    value === "undefined" ||
    value === "null" ||
    (Array.isArray(value) && value.length === 0) ||
    (value instanceof Set && value.size === 0) ||
    (typeof value === "object" && !(value instanceof Set) && !Array.isArray(value) && Object.keys(value as object).length === 0)
  );
}

export default {
  checkValueExistsInEnum,
  isEmpty,
};
