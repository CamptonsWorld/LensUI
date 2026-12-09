// Lens chat: plain messages get a chat reply; only a plain request to act on pages runs as a task
// (2026-12-08, Campton: "only do your task thing if it's a task"). src/browser/ask/converse.ts.
import { describe, expect, test } from "bun:test";
import { intentOf, isSmallTalk, mentionsPage, mightBeTask } from "../browser/ask/converse";

const CHAT = [
  "Hey",
  "hey",
  "Hi!",
  "hello there",
  "Good morning",
  "thanks",
  "Thank you so much",
  "ok",
  "cool",
  "how are you?",
  "What's up",
  "What does this cost?",
  "What's on this page?",
  "how do I install it",
  "How do I book a table here?",
  "Why is the sky blue?",
  "Explain recursion like I'm five",
  "Summarise this page",
  "Summarise the reviews",
  "Which tab is cheaper?",
  "Is this site legit?",
  "can you explain this",
  "Could you tell me what this costs?",
  "tldr",
  "Write a haiku about Lisbon",
  "Draft a reply to Maya saying I'm late",
  "Translate this into Portuguese",
  "Give me three dinner ideas",
  "Tell me a joke",
  "I'm planning a trip to Porto",
  "Book recommendations for a long flight",
  "Order of operations in maths",
  "Compare these two laptops",
  "Find me a good sushi place nearby",
  "I want to book a table for Friday",
  "Should I buy the XM6 or the QC Ultra?",
  "What happens if I click submit?",
  "Open questions about the launch",
  "",
];

const TASK = [
  "Book a table for two at Harbor & Vine Friday 7pm",
  "Book a table for 4 at 8",
  "book me a flight to Lisbon on the 12th",
  "Can you book it?",
  "Could you fill in the form with my details?",
  "fill in the form with my details",
  "Fill out the shipping form",
  "Please click the Next button",
  "Click Accept",
  "Open the cheapest one",
  "open harborandvine.example",
  "Go to amazon and find USB-C cables",
  "Navigate to my orders",
  "Search for vegan restaurants near me",
  "Look up the opening hours on their site",
  "Add this to my cart",
  "Add the blue one to my basket",
  "Add it to my calendar",
  "Buy the 2-pack",
  "Order a large margherita for delivery",
  "Sign me up for the newsletter",
  "Subscribe to this channel",
  "Unsubscribe me from these emails",
  "Send a message to Maya saying I'm running late",
  "Reply to Sam's last email",
  "Apply for this job",
  "Download the PDF",
  "Check out with my saved address",
  "Reserve two seats for the 7:30 show",
  "Schedule a call with Priya for Tuesday",
  "Cancel my order",
  "Scroll down",
  "Lens, open my bookings",
  "Please book the 8:00 slot",
  "Help me fill in this application",
  "Let's book Harbor & Vine for Friday",
  "Hi, book a table for two",
  "Find a table for Friday and book it",
  "Find flights to Lisbon and open the cheapest",
];

describe("chat or task", () => {
  test.each(CHAT)("chat: %p", (m) => expect(intentOf(m)).toBe("chat"));
  test.each(TASK)("task: %p", (m) => expect(intentOf(m)).toBe("task"));

  test("greetings and thanks are small talk, a request after one is not", () => {
    for (const m of ["Hey", "hi there", "Thanks!", "good evening Lens", "cheers"]) expect(isSmallTalk(m)).toBe(true);
    for (const m of ["Hey, book a table", "What's this?", "Hello, can you open my orders", "hi tell me everything about the history of the roman empire in detail"]) expect(isSmallTalk(m)).toBe(false);
  });

  test("a chat that mentions acting offers to do it; questions and tasks don't", () => {
    expect(mightBeTask("I want to book a table for Friday")).toBe(true);
    expect(mightBeTask("Find me a good sushi place and maybe order")).toBe(true);
    for (const m of ["Hey", "What happens if I click submit?", "Book a table for two", "Explain how checkout works"]) expect(mightBeTask(m)).toBe(false);
  });

  test("the open page goes with an ask only when the ask is about it", () => {
    for (const m of ["Summarise this page", "Is this site legit?", "What do the reviews say on this listing", "explain this article"]) expect(mentionsPage(m)).toBe(true);
    for (const m of ["Hey", "Why is the sky blue?", "Write a haiku about Lisbon"]) expect(mentionsPage(m)).toBe(false);
  });
});
