import { useState, useEffect, useRef } from "react";
import { supabase } from "../supabase";
import "../Styles/OpenedGroup.css"

export default function OpenedGroup({ groupID }) {
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userID, setUserID] = useState(null);
  const messagesEndRef = useRef(null);

  // Получаем ID текущего пользователя
  useEffect(() => {
    async function getUser() {
      const { data } = await supabase.auth.getUser();
      setUserID(data?.user?.id);
    }
    getUser();
  }, []);

  // Загружаем данные группы
  useEffect(() => {
    if (!groupID) return;

    loadGroupData();

    // Подписка на новые сообщения
    const channel = supabase
      .channel(`group_${groupID}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "GroupMessages",
          filter: `groupID=eq.${groupID}`,
        },
        async (payload) => {
          const message = payload.new;
          const userData = await getUserData([message.senderID]);
          
          setMessages((prev) => [
            ...prev,
            {
              ...message,
              userData: userData[message.senderID] || {
                nickname: "Аноним",
                avatar_url: null,
              },
            },
          ]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupID]);

  // Прокрутка к последнему сообщению
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  async function loadGroupData() {
    if (!groupID) return;

    try {
      setLoading(true);

      // Загружаем сообщения
      const { data: messagesData, error: messagesError } = await supabase
        .from("GroupMessages")
        .select("*")
        .eq("groupID", groupID)
        .order("created_at", { ascending: true });

      if (messagesError) throw messagesError;

      // Загружаем участников
      const { data: membersData, error: membersError } = await supabase
        .from("GroupMembers")
        .select("userID, role")
        .eq("groupID", groupID);

      if (membersError) throw membersError;

      if (messagesData) {
        const userIds = [...new Set(messagesData.map(msg => msg.senderID))];
        const userData = await getUserData(userIds);
        
        const enrichedMessages = messagesData.map(message => ({
          ...message,
          userData: userData[message.senderID] || {
            nickname: "Аноним",
            avatar_url: null,
          },
        }));
        
        setMessages(enrichedMessages);
      }

      if (membersData) {
        const userIds = membersData.map(member => member.userID);
        const userData = await getUserData(userIds);
        
        const enrichedMembers = membersData.map(member => ({
          ...member,
          userData: userData[member.userID] || {
            nickname: "Пользователь",
            avatar_url: null,
          },
        }));
        
        setMembers(enrichedMembers);
      }
    } catch (error) {
      console.error("Error loading group data:", error);
    } finally {
      setLoading(false);
    }
  }

  async function getUserData(userIDs) {
    if (!userIDs || userIDs.length === 0) return {};

    try {
      const { data, error } = await supabase
        .from("Accounts")
        .select("id, nickname, avatar_url")
        .in("id", userIDs);

      if (error) throw error;

      const userMap = {};
      if (data) {
        data.forEach((user) => {
          userMap[user.id] = {
            nickname: user.nickname || "Пользователь",
            avatar_url: user.avatar_url || null,
          };
        });
      }

      return userMap;
    } catch (error) {
      console.error("Error getting user data:", error);
      return {};
    }
  }

  async function sendMessage() {
    if (!newMessage.trim() || !userID) return;

    try {
      const { error } = await supabase
        .from("GroupMessages")
        .insert({
          groupID: groupID,
          senderID: userID,
          content: newMessage.trim(),
          created_at: new Date().toISOString(),
        });

      if (error) throw error;

      setNewMessage("");
    } catch (error) {
      console.error("Error sending message:", error);
      alert("Ошибка отправки сообщения");
    }
  }

  function scrollToBottom() {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  if (loading) {
    return (
      <div className="chat-loading">
        <div className="loading-spinner"></div>
        <p>Загрузка чата...</p>
      </div>
    );
  }

  return (
    <div className="chat-container">
      <div className="chat-layout">
        {/* Список участников */}
        <div className="members-sidebar">
          <div className="sidebar-header">
            <h3>Участники ({members.length})</h3>
          </div>
          <div className="members-list">
            {members.map((member) => (
              <div key={member.userID} className="member-item">
                <div className="member-avatar">
                  {member.userData?.avatar_url ? (
                    <img src={member.userData.avatar_url} alt="Аватар" />
                  ) : (
                    <div className="avatar-placeholder">
                      {member.userData?.nickname?.[0] || "?"}
                    </div>
                  )}
                </div>
                <div className="member-info">
                  <div className="member-name">
                    {member.userData?.nickname}
                  </div>
                  <div className="member-role">
                    {member.role === "admin" ? "Администратор" : "Участник"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Чат */}
        <div className="chat-main">
          <div className="messages-container">
            {messages.length === 0 ? (
              <div className="no-messages">
                <p>Пока нет сообщений</p>
                <p>Начните общение первым!</p>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`message ${
                    message.senderID === userID ? "my-message" : "other-message"
                  }`}
                >
                  <div className="message-header">
                    <span className="sender-name">
                      {message.userData?.nickname}
                    </span>
                    <span className="message-time">
                      {new Date(message.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                  <div className="message-content">{message.content}</div>
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Форма отправки сообщения */}
          <div className="message-input-area">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
              placeholder="Напишите сообщение..."
              className="message-input"
            />
            <button
              onClick={sendMessage}
              disabled={!newMessage.trim()}
              className="send-button"
            >
              Отправить
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}