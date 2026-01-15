import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../supabase";
import "../Styles/Chat.css";

export default function Chat() {
  const { friend: friendID } = useParams();
  const [meID, setmeID] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  const [text, setText] = useState("")

  //получаем наш id
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.auth.getUser();
      if (cancelled) return;

      if (error) {
        setErr(error.message || "Не удалось получить пользователя");
        setLoading(false);
        return;
      }
      setmeID(data?.user?.id ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  //получаем все соо я-друг
  useEffect(() => {
    if (!meID || !friendID) return; //не дергаем запросы раньше времени
    let cancelled = false;

    (async () => {
      setLoading(true);
      setErr(null);

      const { data, error } = await supabase
        .from("ProfilesChat")
        .select("id, senderID, recipientID, content, created_at")
        .or(
          `and(senderID.eq.${meID},recipientID.eq.${friendID}),and(senderID.eq.${friendID},recipientID.eq.${meID})`
        )
        .order("created_at", { ascending: true });

      if (cancelled) return;

      if (error) {
        setErr(error.message || "Ошибка загрузки сообщений");
        setMessages([]); // не даём стать null
      } else {
        console.log("Загруженные сообщения:", data); // Добавьте это для отладки
        setMessages(data || []); // всегда массив
      }
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [meID, friendID]);

  //онлайн канал я-друг (realtime)
  useEffect(()=>{
    if (!meID || !friendID) return;

    const channel = supabase
      .channel(`chat:${meID}:${friendID}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "ProfilesChat" },
        (payload) => {
          const msg = payload.new;

          // фильтруем на клиенте: только сообщения этой пары
          const isOurs =
            (msg.senderID === meID && msg.recipientID === friendID) ||
            (msg.senderID === friendID && msg.recipientID === meID);

          if (!isOurs) return;

          setMessages((prev) => [...prev, msg]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [meID, friendID])

  function handleChange(e) {
    setText(e.target.value)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    await supabase.from("ProfilesChat").insert({senderID: meID, recipientID: friendID, content: text})
  }

  return (
    <div className="chat-wrap">
      <header className="chat-header">
        <h2>Диалог</h2>
      </header>
      <main className="chat-body">
        {messages.length === 0 && !loading && !err && (
          <div className="chat-empty">Пока нет сообщений</div>
        )}
        {err && <div className="chat-error">Ошибка: {err}</div>}
        {loading && <div className="chat-loading">Загрузка…</div>}
        {messages.map((m) => {
          const mine = m.senderID === meID; //true или false
          return (
            <div key={m.id} className={`msg-row ${mine ? "mine" : "theirs"}`}>
              {/* аватарка друга */}{" "}
              {!mine && (
                <div className="msg-avatar" aria-hidden>
                  {String(m.senderID).slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="msg-bubble">
                {/* само сообщение */}
                <div className="msg-content">{m.content}</div>
                <div className="msg-meta">{m.created_at}</div>
              </div>
              {mine && (
                <div className="msg-avatar mine" aria-hidden>
                  Я
                </div>
              )}
            </div>
          );
        })}
      </main>

      <footer>
        <form onSubmit={handleSubmit}>
          <textarea onChange={handleChange}></textarea>
          <button type="submit">Send</button>
        </form>
      </footer>
    </div>
  );
}

// // 4946d135-3116-4738-9371-22b0c7adb73f   sereja
// // 8272e3cc-e8a4-4231-95b6-df7421f2882d   serj
