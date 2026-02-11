const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const pLimit = require('p-limit');
require('dotenv').config();

// Configuration from Environment Variables
const CONFIG = {
  // Authentication
  REQUIRE_LOGIN: process.env.REQUIRE_LOGIN === 'true',
  LOGIN_URL: process.env.LOGIN_URL,
  USERNAME: process.env.USERNAME || process.env.EMAIL,
  PASSWORD: process.env.PASSWORD,
  
  // Selectors (Generic)
  USER_SELECTOR: process.env.USER_SELECTOR || 'input[name="email"], input[name="username"], #username',
  PASS_SELECTOR: process.env.PASS_SELECTOR || 'input[name="password"], #password',
  SUBMIT_SELECTOR: process.env.SUBMIT_SELECTOR || 'button[type="submit"], #loginbutton',
  
  // URL Construction
  // Example: https://site.com/report?id={{ID}}
  URL_TEMPLATE: process.env.URL_TEMPLATE || (process.env.REPORT_BASE_URL ? `${process.env.REPORT_BASE_URL}{{ID}}` : null),
  
  // Browser & Output
  OUTPUT_DIR: process.env.OUTPUT_DIR || './reports',
  CONCURRENCY_LIMIT: parseInt(process.env.CONCURRENCY_LIMIT) || 10,
  HEADLESS: process.env.HEADLESS === 'false' ? false : true,
  WAIT_TIME: parseInt(process.env.WAIT_TIME) || 3000,
  
  // PDF Settings
  PDF_SCALE: parseFloat(process.env.PDF_SCALE) || 0.75,
  PDF_FORMAT: process.env.PDF_FORMAT || 'A4',
};

async function ensureOutputDir() {
  if (!fs.existsSync(CONFIG.OUTPUT_DIR)) {
    fs.mkdirSync(CONFIG.OUTPUT_DIR, { recursive: true });
  }
}

async function login(page) {
  if (!CONFIG.REQUIRE_LOGIN) return;

  console.log('Logging in...');
  console.log(`Navigating to: ${CONFIG.LOGIN_URL}`);

  await page.goto(CONFIG.LOGIN_URL, { waitUntil: 'networkidle2', timeout: 90000 });
  
  // Wait for either the username field or some evidence we are already logged in
  try {
    await page.waitForSelector(CONFIG.USER_SELECTOR, { timeout: 10000 });
  } catch (e) {
    console.log('Username field not found. Already logged in or different page structure.');
    return;
  }

  await page.click(CONFIG.USER_SELECTOR);
  await page.keyboard.type(CONFIG.USERNAME, { delay: 50 });

  await page.click(CONFIG.PASS_SELECTOR);
  await page.keyboard.type(CONFIG.PASSWORD, { delay: 50 });

  console.log('Typed credentials. Checking for CAPTCHA...');
  const captcha = await page.$('.captcha, [class*="captcha"], #captcha');
  if (captcha) {
    const screenshotPath = './captcha-detected.png';
    await page.screenshot({ path: screenshotPath, fullPage: true });
    throw new Error(`CAPTCHA detected! Screenshot saved to ${screenshotPath}`);
  }

  console.log('Submitting login form...');
  await Promise.all([
    page.keyboard.press('Enter'),
    page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {})
  ]);

  if (page.url().includes(CONFIG.LOGIN_URL)) {
    console.log('Still on login page, trying manual submit click...');
    try {
      await page.click(CONFIG.SUBMIT_SELECTOR);
      await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }).catch(() => {});
    } catch (e) {}
  }

  console.log('Final URL after login:', page.url());
}

async function generatePDF(browser, id, progress) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  try {
    // If id exists, replace placeholder; otherwise use template as is
    const url = id ? CONFIG.URL_TEMPLATE.replace('{{ID}}', id) : CONFIG.URL_TEMPLATE;
    const displayId = id || 'single-run';
    
    progress.completed++;
    console.log(`[${progress.completed}/${progress.total}] Processing: ${displayId}`);

    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
    
    if (CONFIG.WAIT_TIME > 0) {
      await new Promise(r => setTimeout(r, CONFIG.WAIT_TIME));
    }

    const filename = id ? `report_${id}.pdf` : 'report.pdf';
    const pdfPath = path.join(CONFIG.OUTPUT_DIR, filename);
    
    await page.pdf({
      path: pdfPath,
      format: CONFIG.PDF_FORMAT,
      printBackground: true,
      scale: CONFIG.PDF_SCALE,
      margin: { top: '20px', bottom: '20px', left: '20px', right: '20px' }
    });

    progress.success++;
    return { id: displayId, success: true };
  } catch (error) {
    console.error(`  ✗ Failed for ${id || 'URL'}:`, error.message);
    progress.failed++;
    return { id, success: false, error: error.message };
  } finally {
    await page.close();
  }
}

async function getItems() {
  // 1. Try from environment variable
  if (process.env.ITEMS) {
    return process.env.ITEMS.split(',').map(s => s.trim());
  }
  
  // 2. Try from items.txt
  const itemsPath = path.join(process.cwd(), 'items.txt');
  if (fs.existsSync(itemsPath)) {
    const lines = fs.readFileSync(itemsPath, 'utf8')
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0);
    if (lines.length > 0) return lines;
  }

  // 3. If no items found, return a list with a single null to trigger one run
  return [null]; 
}

async function main() {
  const items = await getItems();

  if (!CONFIG.URL_TEMPLATE) {
    console.error('Error: URL_TEMPLATE or REPORT_BASE_URL must be set.');
    process.exit(1);
  }

  await ensureOutputDir();

  console.log(`Starting PDF generation for ${items.length} items...`);
  console.log(`Concurrency: ${CONFIG.CONCURRENCY_LIMIT}, Headless: ${CONFIG.HEADLESS}`);

  const browser = await puppeteer.launch({
    headless: CONFIG.HEADLESS,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-web-security'
    ]
  });

  try {
    if (CONFIG.REQUIRE_LOGIN) {
      const loginPage = await browser.newPage();
      await login(loginPage);
      await loginPage.close();
    }

    const limit = pLimit(CONFIG.CONCURRENCY_LIMIT);
    const progress = { completed: 0, success: 0, failed: 0, total: items.length };

    const tasks = items.map(id =>
      limit(() => generatePDF(browser, id, progress))
    );

    await Promise.all(tasks);

    console.log('=====================================');
    console.log(`✓ Completed: ${progress.success} success, ${progress.failed} failed`);
    console.log(`PDFs saved to: ${path.resolve(CONFIG.OUTPUT_DIR)}`);

  } finally {
    await browser.close();
  }
}

main().catch(console.error);
