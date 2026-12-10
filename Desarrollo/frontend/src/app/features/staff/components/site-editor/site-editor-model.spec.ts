import { fitScale } from './site-editor-model';

describe('fitScale', () => {
  it('CP-RF20-19: fits a desktop frame inside the preview pane', () => {
    // Pane 640 minus the 48px canvas padding leaves 592 for a 1280px frame.
    expect(fitScale(640, 1280)).toBeCloseTo(592 / 1280, 5);
  });

  it('CP-RF20-19: never grows a frame past its real size', () => {
    expect(fitScale(2000, 1280)).toBe(1);
  });

  it('CP-RF20-19: clamps the scale at 20% for a very narrow pane', () => {
    expect(fitScale(100, 1280)).toBe(0.2);
  });

  it('CP-RF20-19: falls back to 100% when the frame has no width', () => {
    expect(fitScale(640, 0)).toBe(1);
  });
});
