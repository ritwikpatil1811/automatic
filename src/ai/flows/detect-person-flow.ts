'use server';

/**
 * @fileOverview A person and fan detection AI agent.
 *
 * - detectPersonAndFan - A function that handles person and fan detection from an image.
 * - DetectPersonInput - The input type for the detectPersonAndFan function.
 * - DetectPersonOutput - The return type for the detectPersonAndFan function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { sendFanOffEmailFlow } from './send-fan-off-email';

const DetectPersonInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A photo of a room, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type DetectPersonInput = z.infer<typeof DetectPersonInputSchema>;

const DetectPersonOutputSchema = z.object({
  personDetected: z.boolean().describe('Whether or not a person is detected in the image.'),
  personCount: z.number().describe('The number of people detected in the image.'),
  fanIsOn: z.boolean().describe('Whether the fan in the image appears to be spinning.'),
  error: z.string().optional().describe('An error message if the detection failed.'),
  turnFanOn: z.boolean().describe('Whether the fan should be turned on.'),
  turnFanOff: z.boolean().describe('Whether the fan should be turned off.'),
});
export type DetectPersonOutput = z.infer<typeof DetectPersonOutputSchema>;

export async function detectPerson(input: DetectPersonInput): Promise<DetectPersonOutput> {
  return detectPersonFlow(input);
}

const prompt = ai.definePrompt({
  name: 'detectPersonPrompt',
  input: {schema: z.object({
    photoDataUri: z
    .string()
    .describe(
      "A photo of a room, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
  })},
  output: {schema: z.object({
    personDetected: z.boolean().describe('Whether or not a person is detected in the image.'),
    personCount: z.number().describe('The number of people detected in the image.'),
    fanIsOn: z.boolean().describe('Whether a fan is visibly spinning in the image.'),
  })},
  prompt: `You are an AI assistant that detects if a person is present in an image, counts them, and determines if a fan is spinning. Analyze the provided image.

Photo: {{media url=photoDataUri}}`,
});

const detectPersonFlow = ai.defineFlow(
  {
    name: 'detectPersonFlow',
    inputSchema: DetectPersonInputSchema,
    outputSchema: DetectPersonOutputSchema,
  },
  async (input) => {
    try {
      // Step 1: Detect person, count, and fan status from the image.
      const {output} = await prompt({photoDataUri: input.photoDataUri});

      const { personDetected, fanIsOn } = output!;

      // Step 2: Determine if the fan should be turned off.
      // This happens only if the room is empty AND the fan is currently running.
      const shouldTurnOff = !personDetected && fanIsOn;
      
      // The fan should never be turned on automatically.
      const shouldTurnOn = false;

      // Step 3: If the fan needs to be turned off, send the email notification.
      if (shouldTurnOff) {
        await sendFanOffEmailFlow();
      }

      // Step 4: Return the results to the client.
      // The client will first use `fanIsOn` to sync the toggle.
      // Then, it will use `turnFanOff` to update the device state.
      return {
        ...output!,
        turnFanOn: shouldTurnOn,
        turnFanOff: shouldTurnOff,
        error: undefined,
      };

    } catch (e: any) {
      console.error(e);
      // Check for rate limit error string
      if (e.message && e.message.includes('429 Too Many Requests')) {
        return {
          personDetected: false,
          personCount: 0,
          fanIsOn: false,
          error: 'Rate limit exceeded. Please wait a moment and try again.',
          turnFanOn: false,
          turnFanOff: false,
        };
      }
      return {
        personDetected: false,
        personCount: 0,
        fanIsOn: false,
        error: 'An unexpected error occurred during detection.',
        turnFanOn: false,
        turnFanOff: false,
      };
    }
  }
);
