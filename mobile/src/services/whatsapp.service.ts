import { apiRequest } from "./api";
import { WhatsAppSendResponse } from "../types/api.types";

export const whatsappService = {
  async sendCloudMessage(parchiId: string, phone?: string): Promise<WhatsAppSendResponse> {
    console.log("sending cloud messages")
    return apiRequest<WhatsAppSendResponse>("whatsapp/send", {
      method: "POST",
      body: JSON.stringify({ parchiId, phone }),
    });
  },
};
