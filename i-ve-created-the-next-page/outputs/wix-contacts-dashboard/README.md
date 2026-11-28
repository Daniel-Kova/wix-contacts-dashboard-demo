# Wix Contacts Dashboard (API Key demo)

A small local dashboard to list, add, edit, and delete Wix contacts.

## Important authentication note

This sample uses a Wix API key only on its server. Never put the key in browser code or commit it to Git. API keys are for server-to-server admin work and aren't available to third-party Wix apps. If you're building an app for the Wix App Market, use Wix OAuth instead.

## Run the demo (no Wix account needed)

Requires Node.js 18+. In this folder run:

```sh
npm start
```

Open http://localhost:3000. Demo mode starts with two sample contacts and lets you exercise all four actions. Data is held in memory and resets when you restart the server.

## Connect your Wix site

1. As the Wix account owner or co-owner, create an API key with only the Contacts permissions needed. See [Generate an API Key](https://dev.wix.com/docs/api-reference/articles/authentication/api-keys/generate-an-api-key).
2. Copy `.env.example` to `.env`, then set `WIX_API_KEY` and `WIX_SITE_ID`.
3. Restart the server. Do not share `.env` or commit it.
4. Your server will call the Wix Contacts REST API using the API key in the `Authorization` header and the site ID in `wix-site-id`.

The contact API implementation uses Wix Contacts v4 endpoints. Updates pass the contact's current `revision`; Wix rejects stale revisions to prevent overwriting newer changes. Some Wix contacts (such as members/owners or contacts with billing subscriptions) cannot be deleted.

## Architecture

- `public/`: browser dashboard; it calls only this app's `/api/contacts` routes.
- `server.js`: Node HTTP server, CRUD routes, and Wix API proxy. Credentials stay server-side.
- Demo mode: in-memory sample data, enabled when Wix credentials are absent.

## Wix documentation

- [API keys and limitations](https://dev.wix.com/docs/api-reference/articles/authentication/about-api-keys)
- [Make REST API calls with an API key](https://dev.wix.com/docs/develop-websites-sdk/code-your-site/authorization/make-rest-api-calls-with-an-api-key)
- [Contacts API overview](https://dev.wix.com/docs/api-reference/crm/members-contacts/contacts/contacts/contact-v4/introduction)
- [Create contact](https://dev.wix.com/docs/api-reference/crm/members-contacts/contacts/contacts/contact-v4/create-contact)
- [Update contact](https://dev.wix.com/docs/api-reference/crm/members-contacts/contacts/contacts/contact-v4/update-contact)
- [Delete contact](https://dev.wix.com/docs/api-reference/crm/members-contacts/contacts/contacts/contact-v4/delete-contact)
- [OAuth for Wix apps](https://dev.wix.com/docs/build-apps/develop-your-app/auth/authenticate-using-oauth)
