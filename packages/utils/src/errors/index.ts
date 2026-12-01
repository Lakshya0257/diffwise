export class FetchError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly statusCode?: number,
  ) {
    super(message);
    this.name = "FetchError";
  }
}

export class BlockedDestinationError extends Error {
  constructor(readonly host: string) {
    super(`Destination ${host} resolves to a non-public address`);
    this.name = "BlockedDestinationError";
  }
}

export class InvalidUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidUrlError";
  }
}
