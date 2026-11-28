/** Size a camera stage with the stream's aspect (16:9 landscape, 9:16 portrait) inside the available box. */
export function fitStage(landscape: boolean, availW: number, availH: number, sidePanel = 300, portraitShare = 0.6) {
  const aspect = landscape ? 16 / 9 : 9 / 16;
  const boxW = landscape ? availW - sidePanel : availW;
  const boxH = landscape ? availH : availH * portraitShare;
  const stageWidth = Math.max(1, Math.min(boxW, boxH * aspect));
  return { stageWidth, stageH: stageWidth / aspect };
}

