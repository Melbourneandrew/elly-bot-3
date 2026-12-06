import { useState, type FormEvent } from 'react';
import { Effect } from 'effect';
import { sendChat, type Conversation, type Message } from './sendChat';
import UserAvatarImage from '../assets/user-avatar.png';

export default function Chat() {
  const [newMessage, setNewMessage] = useState('');
  const [messages, setMessages] = useState<readonly Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [chat, setChat] = useState<Conversation | null>(null);
  const [error, setError] = useState('');
  const handleNewMessage = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const message = newMessage.trim();
    if (!message || loading) return;
    setLoading(true);
    setError('');
    await sendChat(message, chat).pipe(
      Effect.match({
        onSuccess: (result) => {
          setChat({ chatId: result._id, continuation: result.continuation });
          setMessages(result.history);
          setNewMessage('');
        },
        onFailure: () => setError('Elly could not reply. Please try again.'),
      }),
      Effect.ensuring(Effect.sync(() => setLoading(false))),
      Effect.runPromise,
    );
  };

  return (
    <div className="w-[800px] pt-3 m-auto flex flex-col h-screen">
      {/* Moral Code Header w Link */}
      <div className="flex items-center justify-center">
        <div className="font-bold">Chat with Elly from the Moral Code! &nbsp;</div>
        <div>
          More info here:{' '}
          <a href="https://www.MoralCodeTheBook.com" className="text-blue-500 underline">
            MoralCodeTheBook.com
          </a>
        </div>
      </div>

      {/*Chat Messages*/}
      <div className="mt-3 pb-[90px]">
        <div className="chat chat-start">
          <div className="chat-image avatar">
            <div className="w-10 rounded-full">
              <img src="https://m.media-amazon.com/images/I/51R7C0wiWeL.jpg" alt="" />
            </div>
          </div>
          <div className="chat-bubble bg-[#009781] text-white">Hello! I am Elly.</div>
        </div>
        {messages.map((message, index) => {
          return (
            <div
              className={message.role === 'user' ? 'chat chat-end' : 'chat chat-start'}
              key={index}
            >
              <div className="chat-image avatar">
                <div className="w-10 rounded-full">
                  {message.role === 'user' ? (
                    <img src={UserAvatarImage} alt="" />
                  ) : (
                    <img src="https://m.media-amazon.com/images/I/51R7C0wiWeL.jpg" alt="" />
                  )}
                </div>
              </div>
              <div
                className={
                  message.role === 'user'
                    ? 'chat-bubble bg-[#05b79f] text-white'
                    : 'chat-bubble bg-[#009781] text-white'
                }
              >
                {message.content}
              </div>
            </div>
          );
        })}
      </div>
      {/* New message input */}
      <div className="fixed bottom-5 w-[800px]">
        {error && <p role="alert">{error}</p>}
        <form onSubmit={(event) => void handleNewMessage(event)} autoComplete="off">
          <input
            autoComplete="off"
            type="text"
            name="newMessage"
            disabled={loading}
            maxLength={2000}
            placeholder="Send a message to Elly"
            className="input input-bordered w-full max-w"
            value={newMessage}
            onChange={(event) => setNewMessage(event.target.value)}
          />
        </form>
      </div>
    </div>
  );
}
