# Generic PDF Generator

A powerful, highly configurable Puppeteer-based tool to automate logins and generate PDFs from any web page. Designed for high-concurrency and flexibility.

## Features

- **Generic Login**: Works with any site by configuring CSS selectors for username, password, and submit buttons.
- **Optional Authentication**: Toggle login on/off with `REQUIRE_LOGIN`.
- **URL Templating**: Use `{{ID}}` placeholders to generate PDFs for hundreds of unique URLs.
- **Concurrent Processing**: Process multiple pages simultaneously using `p-limit`.
- **Flexible Input**: Provide IDs via `items.txt` or the `ITEMS` environment variable.
- **Customizable PDF**: Control scale, format (A4/Letter), and margins.

## Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure Environment**:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` to match your target website's structure (see [Configuration](#configuration)).

3. **Add Items (Optional)**:
   If you want to process multiple pages, create a file named `items.txt` in the root directory and add your unique IDs or URL segments, one per line. If this file is missing, the script will simply process the `URL_TEMPLATE` once.
   ```text
   101
   102
   ```

## Usage

Run the generator:
```bash
npm start
```

For non-headless debugging:
```bash
HEADLESS=false npm start
```

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `REQUIRE_LOGIN` | Whether the script should perform a login | `false` |
| `LOGIN_URL` | URL of the login page | - |
| `USERNAME` | Login username or email | - |
| `PASSWORD` | Login password | - |
| `USER_SELECTOR` | CSS selector for the username input | `input[name="email"], input[name="username"]` |
| `PASS_SELECTOR` | CSS selector for the password input | `input[name="password"]` |
| `SUBMIT_SELECTOR` | CSS selector for the login button | `button[type="submit"]` |
| `URL_TEMPLATE` | The target URL with `{{ID}}` placeholder | - |
| `CONCURRENCY_LIMIT` | Max simultaneous browser pages | `10` |
| `WAIT_TIME` | Milliseconds to wait for page load | `3000` |
| `PDF_SCALE` | Scale of the PDF rendering (0.1 to 2.0) | `0.75` |
| `OUTPUT_DIR` | Directory for PDF output | `./reports` |

## Advanced: Passing Items via CLI
Instead of `items.txt`, you can pass items directly:
```bash
ITEMS=123,456,789 npm start
```

## Troubleshooting

- **Selector Issues**: If the login fails, inspect the page in a browser and update `USER_SELECTOR`, `PASS_SELECTOR`, or `SUBMIT_SELECTOR` in your `.env`.
- **CAPTCHA**: If a CAPTCHA is detected, the script saves `captcha-detected.png`. You may need to run in `HEADLESS=false` once to solve it manually or adjust concurrency.
- **Dynamic Content**: If the PDF is blank or loading, increase `WAIT_TIME`.

## License
MIT
