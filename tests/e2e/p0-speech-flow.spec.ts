import { test, expect } from '@playwright/test';
import { installMockSpeechRecognition } from '../mocks/mockSpeechRecognition';

test.describe('P0 VoiceFlow Speech Recognition Flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(`
      ${installMockSpeechRecognition.toString()}
      installMockSpeechRecognition();
    `);

    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('page loads with capsule and record button', async ({ page }) => {
    // Main capsule exists
    await expect(page.locator('.voice-capsule')).toBeVisible();

    // Title shows idle state
    await expect(page.locator('.voice-capsule__title')).toHaveText('点击开始语音输入');

    // Record button visible
    await expect(page.locator('.voice-capsule__btn--record')).toBeVisible();

    // Expanded panel not visible initially
    await expect(page.locator('.expanded-panel')).not.toBeVisible();
  });

  test('shows error capsule when browser lacks SpeechRecognition', async ({ page }) => {
    await page.addInitScript(() => {
      delete (window as Record<string, unknown>).SpeechRecognition;
      delete (window as Record<string, unknown>).webkitSpeechRecognition;
    });
    await page.reload();
    await page.waitForLoadState('networkidle');

    // Should show error-state capsule
    await expect(page.locator('.voice-capsule--error')).toBeVisible();
    await expect(page.locator('.voice-capsule__title')).toContainText('浏览器不支持');

    // Record button should not exist in error state
    await expect(page.locator('.voice-capsule__btn--record')).not.toBeVisible();
  });

  test('clicking record button starts recording state', async ({ page }) => {
    await page.locator('.voice-capsule__btn--record').click();

    // Capsule should be in recording state
    await expect(page.locator('.voice-capsule--recording')).toBeVisible();

    // Stop button should replace record button
    await expect(page.locator('.voice-capsule__btn--stop')).toBeVisible();

    // Title shows recording text
    await expect(page.locator('.voice-capsule__title')).toHaveText('正在聆听…');

    // Timer visible during recording
    await expect(page.locator('.voice-capsule__timer')).toBeVisible();
  });

  test('transcript appears in expanded panel after recording', async ({ page }) => {
    // Start recording
    await page.locator('.voice-capsule__btn--record').click();

    // Simulate final speech result
    await page.evaluate(() => {
      window.__mockSpeech.__simulateFinal('我今天想去吃饭');
    });

    // Stop recording
    await page.locator('.voice-capsule__btn--stop').click();

    // Wait for processing to finish (400ms + buffer)
    await page.waitForTimeout(600);

    // Capsule should show result summary
    await expect(page.locator('.voice-capsule--result')).toBeVisible();

    // Click capsule title area to expand
    await page.locator('.voice-capsule__content').click();

    // Expanded panel should show the transcript
    await expect(page.locator('.expanded-panel')).toBeVisible();
    await expect(page.locator('.expanded-panel__textarea')).toContainText('我今天想去吃饭');
  });

  test('mock final result accumulates without duplication', async ({ page }) => {
    await page.locator('.voice-capsule__btn--record').click();

    // Simulate two utterances
    await page.evaluate(() => {
      window.__mockSpeech.__simulateFinal('我今天想');
      window.__mockSpeech.__simulateFinal('去吃饭');
    });

    // Stop recording
    await page.locator('.voice-capsule__btn--stop').click();
    await page.waitForTimeout(600);

    // Open expanded panel
    await page.locator('.voice-capsule__content').click();

    const fullText = await page.locator('.expanded-panel__textarea').textContent();
    expect(fullText).toContain('我今天想去吃饭');
    // Should NOT show duplication
    expect(fullText).not.toContain('我今天想我今天想');
  });

  test('clear button clears transcript and shows status message', async ({ page }) => {
    await page.locator('.voice-capsule__btn--record').click();
    await page.evaluate(() => {
      window.__mockSpeech.__simulateFinal('test content');
    });
    await page.locator('.voice-capsule__btn--stop').click();
    await page.waitForTimeout(600);

    // Open expanded panel
    await page.locator('.voice-capsule__content').click();
    await expect(page.locator('.expanded-panel__textarea')).toBeVisible();

    // Click clear (index 1: 历史=0, 清空=1)
    await page.locator('.expanded-panel__action-btn').nth(1).click();

    // Placeholder should return
    await expect(page.locator('.expanded-panel__textarea')).toHaveValue('');

    // Status message
    await expect(page.locator('.status-banner')).toContainText('已清空');
  });

  test('copy button copies transcript to clipboard', async ({ page }) => {
    await page.locator('.voice-capsule__btn--record').click();
    await page.evaluate(() => {
      window.__mockSpeech.__simulateFinal('copy me');
    });
    await page.locator('.voice-capsule__btn--stop').click();
    await page.waitForTimeout(600);

    // Open expanded panel
    await page.locator('.voice-capsule__content').click();

    // Grant clipboard permission
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    // Click copy (index 2: 历史=0, 清空=1, 复制=2)
    await page.locator('.expanded-panel__action-btn').nth(2).click();

    // Check status message
    await expect(page.locator('.status-banner')).toContainText('已复制到剪贴板');

    // Verify clipboard content
    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toContain('copy me');
  });

  test('action buttons in expanded panel are disabled when empty', async ({ page }) => {
    // Open expanded panel (idle state)
    await page.locator('.voice-capsule__content').click();
    await expect(page.locator('.expanded-panel')).toBeVisible();

    // 清空/复制/导出 should be disabled when no transcript (skip 历史 at index 0)
    await expect(page.locator('.expanded-panel__action-btn').nth(1)).toBeDisabled();
    await expect(page.locator('.expanded-panel__action-btn').nth(2)).toBeDisabled();
    await expect(page.locator('.expanded-panel__action-btn').nth(3)).toBeDisabled();
  });

  test('export menu shows format options when transcript is non-empty', async ({ page }) => {
    // Record and get some text first
    await page.locator('.voice-capsule__btn--record').click();
    await page.evaluate(() => {
      window.__mockSpeech.__simulateFinal('今天天气真好');
    });
    await page.locator('.voice-capsule__btn--stop').click();
    await page.waitForTimeout(600);

    // Open expanded panel
    await page.locator('.voice-capsule__content').click();
    await expect(page.locator('.expanded-panel')).toBeVisible();

    // Click export button (index 3: 历史=0, 清空=1, 复制=2, 导出=3)
    await page.locator('.expanded-panel__action-btn').nth(3).click();

    // Export menu should appear with markdown and txt options
    await expect(page.locator('.expanded-panel__export-menu')).toBeVisible();
    await expect(page.locator('.expanded-panel__export-menu-item').first()).toHaveText('Markdown');
    await expect(page.locator('.expanded-panel__export-menu-item').nth(1)).toHaveText('TXT');

    // Clicking a menu item closes the menu (Markdown in web mode triggers Blob download)
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 5000 }),
      page.locator('.expanded-panel__export-menu-item').first().click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/VoiceFlow_.*\.md/);
    await expect(page.locator('.expanded-panel__export-menu')).not.toBeVisible();
  });

  test('status message auto-dismisses after 2 seconds', async ({ page }) => {
    await page.locator('.voice-capsule__btn--record').click();
    await page.evaluate(() => {
      window.__mockSpeech.__simulateFinal('test');
    });
    await page.locator('.voice-capsule__btn--stop').click();
    await page.waitForTimeout(600);

    // Open expanded panel and click clear (index 1: 历史=0, 清空=1)
    await page.locator('.voice-capsule__content').click();
    await page.locator('.expanded-panel__action-btn').nth(1).click();

    // Should appear
    await expect(page.locator('.status-banner')).toBeVisible();

    // Should disappear after ~2 seconds
    await expect(page.locator('.status-banner')).not.toBeVisible({ timeout: 3000 });
  });
});
