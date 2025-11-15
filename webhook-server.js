#!/usr/bin/env node

import express from 'express';
import { Resend } from 'resend';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
app.use(express.json());

// Check for required environment variables
if (!process.env.RESEND_API_KEY) {
  console.error('ERROR: RESEND_API_KEY is not set in environment variables');
  console.error('Please add RESEND_API_KEY to your .env file');
  process.exit(1);
}

// Initialize Resend client
const resend = new Resend(process.env.RESEND_API_KEY);

// Ensure input directory exists
const INPUT_DIR = path.join(__dirname, 'input');
if (!fs.existsSync(INPUT_DIR)) {
  fs.mkdirSync(INPUT_DIR, { recursive: true });
}

/**
 * Download an attachment from Resend and save it to the input directory
 */
async function downloadAttachment(emailId, attachmentId) {
  try {
    // Retrieve attachment metadata and download URL
    const { data: attachment, error: attachmentError } = await resend.emails.receiving.attachments.get({
      id: attachmentId,
      emailId: emailId,
    });

    if (attachmentError) {
      throw new Error(`Failed to get attachment: ${attachmentError.message}`);
    }

    if (!attachment) {
      console.error(`Attachment ${attachmentId} not found`);
      return null;
    }

    // Use download_url if available, otherwise try content field
    let buffer;
    if (attachment.download_url) {
      // Download the attachment from URL
      const response = await fetch(attachment.download_url);
      if (!response.ok) {
        throw new Error(`Failed to download attachment: ${response.statusText}`);
      }
      buffer = await response.arrayBuffer();
    } else if (attachment.content) {
      // Decode base64 content if provided directly
      buffer = Buffer.from(attachment.content, 'base64');
    } else {
      throw new Error(`No download URL or content found for attachment ${attachmentId}`);
    }

    const fileExtension = path.extname(attachment.filename).toLowerCase();
    const timestamp = Date.now();
    const baseFilename = path.basename(attachment.filename, fileExtension);
    const tempFilepath = path.join(INPUT_DIR, `temp-${timestamp}-${baseFilename}${fileExtension}`);
    const finalFilepath = path.join(INPUT_DIR, `email-${timestamp}-${baseFilename}.jpg`);

    // Save the original file temporarily
    fs.writeFileSync(tempFilepath, Buffer.from(buffer));
    console.log(`Downloaded attachment to temp file: ${tempFilepath}`);

    // Convert to JPG using ImageMagick if it's not already a JPG
    const imageExtensions = ['.jpg', '.jpeg'];
    const lowerExt = fileExtension.toLowerCase();
    
    if (!imageExtensions.includes(lowerExt)) {
      try {
        console.log(`Converting ${fileExtension} to JPG...`);
        // Use ImageMagick to convert to JPG
        // -flatten removes alpha channel if present
        // -quality 95 maintains good quality
        // Try 'magick' command first (ImageMagick 7+), fallback to 'convert' (ImageMagick 6)
        let convertCmd;
        try {
          await execAsync('which magick');
          convertCmd = 'magick';
        } catch {
          convertCmd = 'convert';
        }
        
        await execAsync(`${convertCmd} "${tempFilepath}" -flatten -quality 95 "${finalFilepath}"`);
        // Remove temp file
        fs.unlinkSync(tempFilepath);
        console.log(`Converted to JPG: ${finalFilepath}`);
      } catch (convertError) {
        console.error(`Error converting image: ${convertError.message}`);
        // Clean up temp file
        try {
          fs.unlinkSync(tempFilepath);
        } catch {}
        throw new Error(`Failed to convert image from ${fileExtension} to JPG: ${convertError.message}`);
      }
    } else {
      // Already a JPG/JPEG, just rename
      fs.renameSync(tempFilepath, finalFilepath);
      console.log(`Saved as JPG: ${finalFilepath}`);
    }

    return finalFilepath;
  } catch (error) {
    console.error(`Error downloading attachment ${attachmentId}:`, error);
    return null;
  }
}

/**
 * Process a received email by downloading all attachments
 */
async function processEmail(emailId) {
  try {
    // Get the received email details
    // Note: The Resend SDK expects the ID as a direct string parameter, not an object
    const { data: email, error: emailError } = await resend.emails.receiving.get(emailId);

    if (emailError) {
      throw new Error(`Failed to get email: ${emailError.message}`);
    }

    if (!email) {
      console.log(`Email ${emailId} not found`);
      return;
    }

    // The email response already includes attachments array
    let attachments = email.attachments || [];

    // Log email details for debugging
    console.log(`Email subject: ${email.subject || 'No subject'}`);
    console.log(`Email from: ${email.from || 'Unknown'}`);
    console.log(`Attachments in email response: ${attachments.length}`);

    if (!attachments || attachments.length === 0) {
      console.log(`No attachments found in email ${emailId}`);
      return;
    }

    console.log(`Processing email ${emailId} with ${attachments.length} attachment(s)`);

    // Download each attachment
    for (const attachment of attachments) {
      // Only process image attachments
      const contentType = (attachment.content_type || '').toLowerCase();
      const filename = attachment.filename || '';
      const fileExt = path.extname(filename).toLowerCase();
      
      // Check if it's an image by content type or file extension
      const isImage = contentType.startsWith('image/') || 
                     ['.jpg', '.jpeg', '.png', '.heic', '.heif', '.gif', '.bmp', '.webp'].includes(fileExt);
      
      if (isImage) {
        await downloadAttachment(emailId, attachment.id);
      } else {
        console.log(`Skipping non-image attachment: ${attachment.filename} (${contentType})`);
      }
    }
  } catch (error) {
    console.error(`Error processing email ${emailId}:`, error);
  }
}

/**
 * Webhook endpoint for Resend Inbound
 */
app.post('/webhook', async (req, res) => {
  try {
    const event = req.body;

    // Log the raw event for debugging
    console.log('Received webhook event:', JSON.stringify(event, null, 2));

    // Handle email.received event
    if (event.type === 'email.received') {
      const emailId = event.data?.id || event.data?.email_id || event.data?.email?.id;
      
      if (!emailId) {
        console.error('No email ID found in webhook payload:', JSON.stringify(event.data, null, 2));
        // Still return 200 to prevent Resend from retrying
        return res.status(200).json({ received: true, error: 'Missing email ID' });
      }

      console.log(`Processing received email: ${emailId}`);

      // Process the email asynchronously (don't block the webhook response)
      processEmail(emailId).catch(err => {
        console.error('Error in async email processing:', err);
      });

      // Respond immediately to Resend (within timeout window)
      return res.status(200).json({ received: true });
    } else {
      console.log(`Ignoring event type: ${event.type || 'unknown'}`);
      return res.status(200).json({ received: true, ignored: true });
    }
  } catch (error) {
    console.error('Error processing webhook:', error);
    // Always return 200 to prevent Resend from retrying on our errors
    return res.status(200).json({ received: true, error: 'Internal server error' });
  }
});

/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'ok',
    timestamp: new Date().toISOString(),
    resendApiKey: process.env.RESEND_API_KEY ? 'configured' : 'missing'
  });
});

/**
 * Root endpoint
 */
app.get('/', (req, res) => {
  res.status(200).json({ 
    service: 'Inbound Message Printer Webhook',
    endpoints: {
      webhook: '/webhook',
      health: '/health'
    }
  });
});

// Add error handler for unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Add error handler for uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, (err) => {
  if (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
  console.log(`Webhook server listening on port ${PORT}`);
  console.log(`Webhook URL: http://localhost:${PORT}/webhook`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`Input directory: ${INPUT_DIR}`);
  console.log(`Resend API Key: ${process.env.RESEND_API_KEY ? 'Set ✓' : 'Missing ✗'}`);
});

