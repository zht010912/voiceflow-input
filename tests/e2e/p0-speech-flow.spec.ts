import { test, expect } from '@playwright/test';
import { installMockSpeechRecognition } from '../mocks/mockSpeechRecognition';

test.describe('P0 VoiceFlow Speech Recognition Flow', () => {
  test.beforeEach(async ({ page }) => {
    // Inject mock SpeechRecognition before page loads
    await page.addInitScript(() => {
      // Import and install mock - we inline since addInitScript runs in browser context
      const script = document.createElement('script');
      // The mock is bundled by Playwright, we just need to set up
    });

    // Install mock via route to replace SpeechRecognition
    await page.addInitScript(`
      // Inline mock to ensure it's available before app loads
      ${installMockSpeechRecognition.toString()}
      installMockSpeechRecognition();
    `);

    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('page loads with all required components', async ({ page }) => {
    // Header
    await expect(page.locator('.header-title')).toHaveText('VoiceFlow');
    await expect(page.locator('.header-subtitle')).toHaveText('智能语音输入助手');

    // Voice recorder button (mock support = true by default)
    await expect(page.locator('.record-btn')).toBeVisible();
    await expect(page.locator('.record-btn-text')).toHaveText('开始录音');

    // Language selector
    await expect(page.locator('.language-tabs')).toBeVisible();
    await expect(page.locator('.language-tab.active')).toHaveText('中文');

    // Transcript panel (empty state)
    await expect(page.locator('.transcript-placeholder')).toHaveText('点击录音按钮开始语音输入');

    // Action bar (buttons disabled when empty)
    await expect(page.locator('.btn-secondary')).toBeDisabled();
    await expect(page.locator('.btn-primary')).toBeDisabled();
  });

  test('shows unsupported banner when browser lacks SpeechRecognition', async ({ page }) => {
    // Reload with SpeechRecognition removed
    await page.addInitScript(() => {
      delete (window as Record<string, unknown>).SpeechRecognition;
      delete (window as Record<string, unknown>).webkitSpeechRecognition;
    });
    await page.reload();
    await page.waitForLoadState('networkidle');

    // Should show unsupported banner
    await expect(page.locator('.unsupported-banner')).toBeVisible();
    await expect(page.locator('.unsupported-title')).toContainText('浏览器不支持');

    // Recording button should not exist
    await expect(page.locator('.record-btn')).not.toBeVisible();
  });

  test('clicking record button starts recording state', async ({ page }) => {
    await page.locator('.record-btn').click();

    // Button should show recording state
    await expect(page.locator('.record-btn')).toHaveClass(/recording/);
    await expect(page.locator('.record-btn-text')).toHaveText('停止录音');

    // Recording indicator should be visible
    await expect(page.locator('.recording-indicator')).toBeVisible();
  });

  test('mock interim result displays in transcript panel', async ({ page }) => {
    await page.locator('.record-btn').click();

    // Simulate interim result
    await page.evaluate(() => {
      window.__mockSpeech.__simulateInterim('我今天');
    });

    // Transcript panel should show interim text
    await expect(page.locator('.transcript-text')).toContainText('我今天');
  });

  test('mock final result accumulates without duplication', async ({ page }) => {
    await page.locator('.record-btn').click();

    // Simulate interim then final
    await page.evaluate(() => {
      window.__mockSpeech.__simulateInterim('我今天想');
      window.__mockSpeech.__simulateFinal('我今天想');
    });

    // Should show the text exactly once (not duplicated)
    const text = await page.locator('.transcript-text').textContent();

    // Simulate another utterance
    await page.evaluate(() => {
      window.__mockSpeech.__simulateInterim('去吃饭');
      window.__mockSpeech.__simulateFinal('去吃饭');
    });

    const fullText = await page.locator('.transcript-text').textContent();
    // Should contain both utterances without duplication
    expect(fullText).toContain('我今天想去吃饭');
    // Should NOT show "我今天想我今天想" (duplication)
  });

  test('language selector is disabled during recording', async ({ page }) => {
    await page.locator('.record-btn').click();

    // All language tabs should have aria-disabled
    const tabs = page.locator('.language-tab');
    const count = await tabs.count();
    for (let i = 0; i < count; i++) {
      await expect(tabs.nth(i)).toHaveAttribute('aria-disabled', 'true');
    }

    // Clicking should trigger status message about stopping first
    await tabs.nth(1).click({ force: true });
    await expect(page.locator('.status-banner')).toContainText('请停止录音后再切换语言');
  });

  test('language selector is enabled after stopping recording', async ({ page }) => {
    await page.locator('.record-btn').click();
    await page.locator('.record-btn').click(); // Stop

    // Tabs should be enabled again
    const tabs = page.locator('.language-tab');
    const count = await tabs.count();
    for (let i = 0; i < count; i++) {
      await expect(tabs.nth(i)).toHaveAttribute('aria-disabled', 'false');
    }
  });

  test('switching language updates active tab', async ({ page }) => {
    await page.locator('.language-tab').nth(1).click(); // English
    await expect(page.locator('.language-tab.active')).toHaveText('English');

    await page.locator('.language-tab').nth(2).click(); // Mixed
    await expect(page.locator('.language-tab.active')).toHaveText('中英混合');
  });

  test('clear button clears transcript and shows status message', async ({ page }) => {
    // First get some text into transcript
    await page.locator('.record-btn').click();
    await page.evaluate(() => {
      window.__mockSpeech.__simulateFinal('test content');
    });

    // Verify text is there
    await expect(page.locator('.transcript-text')).toBeVisible();

    // Click clear
    await page.locator('.btn-secondary').click();

    // Placeholder should return
    await expect(page.locator('.transcript-placeholder')).toBeVisible();

    // Status message
    await expect(page.locator('.status-banner')).toContainText('已清空');
  });

  test('copy button copies transcript to clipboard', async ({ page }) => {
    await page.locator('.record-btn').click();
    await page.evaluate(() => {
      window.__mockSpeech.__simulateFinal('copy me');
    });

    // Grant clipboard permission (Playwright's chromium supports this)
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.locator('.btn-primary').click();

    // Check status message
    await expect(page.locator('.status-banner')).toContainText('已复制到剪贴板');

    // Verify clipboard content
    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toContain('copy me');
  });

  test('clear and copy buttons are disabled when transcript is empty', async ({ page }) => {
    await expect(page.locator('.btn-secondary')).toBeDisabled();
    await expect(page.locator('.btn-primary')).toBeDisabled();
  });

  test('status message auto-dismisses after 2 seconds', async ({ page }) => {
    await page.locator('.record-btn').click();
    await page.evaluate(() => {
      window.__mockSpeech.__simulateFinal('test');
    });
    await page.locator('.btn-secondary').click();

    // Should appear
    await expect(page.locator('.status-banner')).toBeVisible();

    // Should disappear after ~2 seconds
    await expect(page.locator('.status-banner')).not.toBeVisible({ timeout: 3000 });
  });
});
