export class ApiError extends Error {

    readonly status: number;
    readonly messages: Record<string, string>;

    constructor(status: number, messages: Record<string, string> = {}) {
        super(`Request failed with ${status}`);
        this.status = status;
        this.messages = messages;
    }
}

const parse = async (response: Response): Promise<unknown> =>
    response.json().catch(() => ({}));

const failure = (status: number, body: unknown): ApiError =>
    new ApiError(status, (body as { messages?: Record<string, string> }).messages ?? {});

export const getJson = async <T>(url: string): Promise<T> => {

    const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin'
    });

    const body = await parse(response);

    if (!response.ok) {
        throw failure(response.status, body);
    }

    return body as T;
};

export const sendJson = async <T>(method: 'PUT' | 'DELETE', url: string, payload?: unknown): Promise<T> => {

    const response = await fetch(url, {
        method,
        headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: payload === undefined ? undefined : JSON.stringify(payload)
    });

    const body = await parse(response);

    if (!response.ok) {
        throw failure(response.status, body);
    }

    return body as T;
};
