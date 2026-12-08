
import { v2 as cloudinary } from "cloudinary";

const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

if (!cloudName || !apiKey || !apiSecret) {
  console.warn(
    "Cloudinary configuration is incomplete. PDF uploads will not work."
  );
}

cloudinary.config({
  cloud_name: cloudName,
  api_key: apiKey,
  api_secret: apiSecret,
  secure: true,
});

export const uploadLegislationPdf = async ({
  buffer,
  legislationId,
  originalName,
}) => {
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("Cloudinary environment variables are missing.");
  }

  const safeName = String(originalName || "document")
    .replace(/\.pdf$/i, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 80);

  const publicId = `lexbd/legislation/${legislationId}/${Date.now()}_${safeName}`;

  const base64File = buffer.toString("base64");
  const dataUri = `data:application/pdf;base64,${base64File}`;

  const result = await cloudinary.uploader.upload(dataUri, {
    resource_type: "image",
    public_id: publicId,
    format: "pdf",
    overwrite: false,
    unique_filename: true,
    use_filename: false,
    tags: ["lexbd", "legislation", `legislation_${legislationId}`],
  });

  return {
    secureUrl: result.secure_url,
    publicId: result.public_id,
    bytes: result.bytes,
    format: result.format,
  };
};

export const deleteLegislationPdf = async (publicId) => {
  if (!publicId) return;

  return cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    invalidate: true,
  });
};

export default cloudinary;
