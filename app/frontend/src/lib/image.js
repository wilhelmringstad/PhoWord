function loadElement(file) {
  return new Promise((resolve, reject) => {
    const address = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(address);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(address);
      reject(new Error("unreadable"));
    };
    image.src = address;
  });
}

async function decode(file) {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch (error) {
      return loadElement(file);
    }
  }
  return loadElement(file);
}

export async function fileToJpeg(file, { maxSize = 1280, quality = 0.9 } = {}) {
  if (!file || !String(file.type || "").startsWith("image/")) {
    throw new Error("That file isn't a photo. Choose a JPG or PNG picture.");
  }
  let source;
  try {
    source = await decode(file);
  } catch (error) {
    throw new Error("This photo format can't be opened here. Try a JPG or PNG picture.");
  }
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  const ratio = Math.min(1, maxSize / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  if (source.close) {
    source.close();
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The photo couldn't be prepared. Try another one."))),
      "image/jpeg",
      quality
    );
  });
}
