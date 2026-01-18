import { useState } from "react";
import { toast } from "sonner";

type UseScreenshotReturn = {
  takeScreenshot: () => Promise<void>;
  isCapturing: boolean;
};

export function useScreenshot(): UseScreenshotReturn {
  const [isCapturing, setIsCapturing] = useState(false);

  const takeScreenshot = async () => {
    if (isCapturing) return;
    setIsCapturing(true);

    try {
      // 1. Get selected source
      const selectedSource = await window.electronAPI.getSelectedSource();
      if (!selectedSource) {
        toast.error("Please select a source first");
        setIsCapturing(false);
        return;
      }

      // 2. Hide HUD
      window.electronAPI.hudOverlayHide();

      // Wait for hide animation/minimization
      await new Promise(resolve => setTimeout(resolve, 300));

      // 3. Capture stream
      const stream = await (navigator.mediaDevices as any).getUserMedia({
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: "desktop",
            chromeMediaSourceId: selectedSource.id,
            maxWidth: 3840,
            maxHeight: 2160,
          },
        },
      });

      // 4. Capture frame
      const videoTrack = stream.getVideoTracks()[0];
      const imageCapture = new (window as any).ImageCapture(videoTrack);
      const bitmap = await imageCapture.grabFrame();

      // Stop tracks immediately
      videoTrack.stop();
      stream.getTracks().forEach((track: any) => track.stop());

      // 5. Convert to Buffer
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error("Could not get canvas context");

      ctx.drawImage(bitmap, 0, 0);

      canvas.toBlob(async (blob) => {
        if (!blob) {
            toast.error("Failed to create image blob");
            setIsCapturing(false);
            window.electronAPI.hudOverlayRestore();
            return;
        }

        const arrayBuffer = await blob.arrayBuffer();
        const timestamp = Date.now();
        const fileName = `screenshot-${timestamp}.png`;

        // 6. Save
        const result = await window.electronAPI.saveScreenshot(arrayBuffer, fileName);

        // 7. Restore HUD and Notify
        window.electronAPI.hudOverlayRestore();

        if (result.success) {
          toast.success("Screenshot saved!", {
            description: `Saved to ${result.path}`,
            duration: 4000
          });
        } else {
          toast.error("Failed to save screenshot", {
            description: result.message || result.error
          });
        }

        setIsCapturing(false);
      }, 'image/png');

    } catch (error) {
      console.error("Screenshot failed:", error);
      window.electronAPI.hudOverlayRestore();
      toast.error("Screenshot failed");
      setIsCapturing(false);
    }
  };

  return { takeScreenshot, isCapturing };
}
