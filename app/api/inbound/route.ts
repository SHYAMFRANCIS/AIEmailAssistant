import {NextResponse} from "next/server";
import {saveMessage, upsertContactFromInbound, shouldSendWelcome, markWelcomeSent} from "@/lib/db"
import {sendWelcomeEmail, sendAssistantReplyEmail} from "@/lib/email"
import type {InboundPayload} from "@/lib/types";
import {inboundAssistantSystemPrompt} from "@/lib/prompts/inbound-assistant";
import {ollamaChat} from "@/lib/ollama";

export async function POST(request: Request) {
    const payload: InboundPayload = await request.json();

    const senderEmail = payload.FromFull.Email;
    const displayName = payload.FromFull?.Name?.trim() || null;
    const subject = payload.Subject || "(no subject)";
    const userMessage = (payload.TextBody || "").trim();
    const messageId = payload.MessageID;

    if (!userMessage) {
        return NextResponse.json({status: "empty message, skipped"})
    }

    const conversationKey = messageId;

    await upsertContactFromInbound(senderEmail, displayName);

    if (await shouldSendWelcome(senderEmail)) {
        try {
            await sendWelcomeEmail(senderEmail, displayName);
            await markWelcomeSent(senderEmail)
        } catch (err) {
            console.error("[inbound] welcome failed", err)
        }
    }

    await saveMessage(conversationKey, "user", userMessage);

    let reply: string;
    try {
        reply = await ollamaChat(inboundAssistantSystemPrompt, userMessage);
    } catch (err) {
        console.error("[inbound] ollama failed", err);
        reply = "Sorry, I was unable to generate a response right now.";
    }

    await sendAssistantReplyEmail({
        to: senderEmail,
        subject: subject.startsWith("Re:") ? subject : `Re: ${subject}`,
        textBody: reply,
        messageId: messageId
    })

    await saveMessage(conversationKey, "assistant", reply);

    console.log(`[inbound] replied to ${senderEmail} | inbound: ${messageId}`)
    console.log(`[outbound] replied with: ${reply}`)

    return NextResponse.json({status: "ok"})
}