// Błąd z kodem HTTP - serwisy rzucają go, a handler błędów Expressa zamienia na odpowiedź JSON.
export class HttpError extends Error {
    constructor(public readonly status: number, message: string) {
        super(message);
    }
}
