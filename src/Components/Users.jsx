import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { Link } from "react-router-dom";
import "../Styles/Users.css";

export default function Users() {
    const [profiles, setProfiles] = useState([])
    const [meID, setMeID] = useState("")
    const [friendProcess, setFriendProcess] = useState([])
    const [friendTrue, setFriendTrue] = useState([])
    const [isLoading, setIsLoading] = useState(true)
    const [currentUserEmail, setCurrentUserEmail] = useState("")

    useEffect(() => {
        async function loadData() {
            const { data } = await supabase.auth.getUser();
            if (data?.user) {
                setMeID(data.user.id);
                setCurrentUserEmail(data.user.email);
            }
        }
        loadData();
    }, [])

    useEffect(()=>{
        async function loadData() {
            setIsLoading(true);
            const {data} = await supabase.from("Profiles").select("id, email")
            const filteredProfiles = data?.filter(profile => profile.id !== meID) || [];
            setProfiles(filteredProfiles)
            setIsLoading(false);
        }

        loadData()
    }, [meID])

    useEffect(()=>{
        if (!meID) return;

        async function loadFriendsData() {
            const {data: friendsData} = await supabase
                .from("FriendshipChat")
                .select("id, requester_id, adresser_id, status")
                .or(`requester_id.eq.${meID}, adresser_id.eq.${meID}`)
                .eq("status", true)
            setFriendTrue(friendsData || []);

            const {data: requestsData} = await supabase
                .from("FriendshipChat")
                .select("id, requester_id, adresser_id, status")
                .or(`requester_id.eq.${meID}, adresser_id.eq.${meID}`)
                .eq("status", false)
            setFriendProcess(requestsData || []);
        }

        loadFriendsData();
    }, [meID])

    async function sendFriendRequest(adresser_id) {
        if (!meID) return;

        const {data} = await supabase.from("FriendshipChat").insert([
            {
                requester_id: meID,
                adresser_id: adresser_id,
                status: false,
            },
        ])
        .select()

        if (data) {
            setFriendProcess((prev) => [...prev, data[0]])
        }
    }

    // Функция отзыва заявки
    async function cancelFriendRequest(targetUserId) {
        const request = friendProcess.find(
            (item) => item.requester_id === meID && item.adresser_id === targetUserId
        );

        if (!request) return;

        try {
            const { error } = await supabase
                .from("FriendshipChat")
                .delete()
                .eq("id", request.id);

            if (error) {
                console.error("Ошибка при отзыве заявки:", error);
                return;
            }

            setFriendProcess((prev) => prev.filter((item) => item.id !== request.id));
        } catch (error) {
            console.error("Ошибка:", error);
        }
    }

    async function acceptFriendRequest(requestID) {
        const request = friendProcess.find(
            (item) => item.requester_id === requestID && item.adresser_id === meID
        )

        if (!request) return;

        const {data} = await supabase
            .from("FriendshipChat")
            .update({status: true})
            .eq("id", request.id)
            .select()

        if (data) {
            setFriendProcess((prev) => prev.filter((item) => item.id !== request.id))
            setFriendTrue((prev) => [...prev, data[0]])
        }
    }

    async function rejectFriendRequest(requestID) {
        const request = friendProcess.find(
            (item) => item.requester_id === requestID && item.adresser_id === meID
        )

        if (!request) return;

        await supabase
            .from("FriendshipChat")
            .delete()
            .eq("id", request.id)
        
        setFriendProcess((prev) => prev.filter((item) => item.id !== request.id))
    }

    async function removeFriend(friendID) {
        const friendship = friendTrue.find(item => 
            (item.requester_id === meID && item.adresser_id === friendID) ||
            (item.requester_id === friendID && item.adresser_id === meID)
        );

        if (!friendship) return;

        if (!window.confirm("Вы уверены, что хотите удалить этого пользователя из друзей?")) {
            return;
        }

        try {
            const { error } = await supabase
                .from("FriendshipChat")
                .delete()
                .eq("id", friendship.id);

            if (error) {
                console.error("Ошибка при удалении друга:", error);
                alert("Не удалось удалить друга");
                return;
            }

            setFriendTrue((prev) => prev.filter((item) => item.id !== friendship.id));
            
        } catch (error) {
            console.error("Ошибка:", error);
            alert("Произошла ошибка при удалении");
        }
    }

    function getFriendStatus(targetUserId) {
        if (targetUserId === meID) return 'self';

        const isFriend = friendTrue?.some(item => 
            item?.requester_id === targetUserId || item?.adresser_id === targetUserId
        );
        if (isFriend) return 'friend';

        const myRequest = friendProcess?.find(item => 
            item?.requester_id === meID && item?.adresser_id === targetUserId
        );
        if (myRequest) return 'request_sent';

        const theirRequest = friendProcess?.find(item => 
            item?.requester_id === targetUserId && item?.adresser_id === meID
        );
        if (theirRequest) return 'request_recieved';

        return 'none';
    }

    const getAvatarLetter = (email) => {
        return email ? email.charAt(0).toUpperCase() : 'U';
    }

    // ПРАВИЛЬНО рассчитываем статистику
    const totalFriends = friendTrue?.length || 0;
    
    // Входящие заявки - где Я получатель (adresser_id)
    const incomingRequests = friendProcess?.filter(item => 
        item?.adresser_id === meID
    ).length || 0;
    
    // Исходящие заявки - где Я отправитель (requester_id)
    const outgoingRequests = friendProcess?.filter(item => 
        item?.requester_id === meID
    ).length || 0;

    const filteredProfiles = profiles.filter(profile => profile.id !== meID);

    if (isLoading) {
        return (
            <div className="users-container">
                <div className="users-loading">
                    <div className="loading-spinner"></div>
                    <p className="loading-text">Загрузка пользователей...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="users-container">
            <div className="users-header">
                <h2>Пользователи</h2>
                <p className="users-subtitle">Найдите друзей и начните общение</p>
                
                {currentUserEmail && (
                    <div className="current-user-info">
                        <div className="current-user-card">
                            <div className="current-user-avatar">
                                {getAvatarLetter(currentUserEmail)}
                            </div>
                            <div className="current-user-details">
                                <h3>Ваш профиль</h3>
                                <p>{currentUserEmail}</p>
                                <div className="current-user-stats">
                                    <span>Друзей: {totalFriends}</span>
                                    <span>Входящих заявок: {incomingRequests}</span>
                                    <span>Исходящих заявок: {outgoingRequests}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div className="users-stats">
                <div className="stat-item">
                    <span className="stat-number">{filteredProfiles.length}</span>
                    <span className="stat-label">Других пользователей</span>
                </div>
                <div className="stat-item">
                    <span className="stat-number">{totalFriends}</span>
                    <span className="stat-label">Друзей</span>
                </div>
                <div className="stat-item">
                    <span className="stat-number">{incomingRequests}</span>
                    <span className="stat-label">Входящих заявок</span>
                </div>
            </div>

            {filteredProfiles.length === 0 ? (
                <div className="users-empty">
                    <p>Других пользователей не найдено</p>
                </div>
            ) : (
                <ul className="users-list">
                    {filteredProfiles.map((element) => {
                        const friendStatus = getFriendStatus(element.id);
                        
                        return (
                            <li key={element.id} className={`user-item ${friendStatus === 'friend' ? 'friend-item' : ''}`}>
                                <div className="user-avatar">
                                    {getAvatarLetter(element.email)}
                                </div>
                                <div className="user-info">
                                    <h3 className="user-email">
                                        <Link to={`/chat/${element.id}`}>{element.email}</Link>
                                    </h3>
                                    <p className="user-id">ID: {element.id.substring(0, 8)}...</p>
                                    <div className="user-badges">
                                        {friendStatus === 'friend' && <span className="badge badge-friend">Друг</span>}
                                        {friendStatus === 'request_recieved' && <span className="badge badge-pending">Заявка</span>}
                                        {friendStatus === 'request_sent' && <span className="badge badge-sent">Отправлено</span>}
                                    </div>
                                </div>
                                <div className="user-actions">
                                    {friendStatus === "none" && (
                                        <button 
                                            className="btn-add"
                                            onClick={() => sendFriendRequest(element.id)}
                                        >
                                            Добавить в друзья
                                        </button>
                                    )}

                                    {friendStatus === "request_sent" && (
                                        <div className="sent-request-actions">
                                            <button className="btn-pending">
                                                Заявка отправлена
                                            </button>
                                            <button 
                                                className="btn-cancel-request"
                                                onClick={() => cancelFriendRequest(element.id)}
                                                title="Отозвать заявку"
                                            >
                                                Отозвать
                                            </button>
                                        </div>
                                    )}

                                    {friendStatus === "friend" && (
                                        <div className="friend-actions">
                                            <button className="btn-friend">
                                                В друзьях
                                            </button>
                                            <button 
                                                className="btn-remove-friend"
                                                onClick={() => removeFriend(element.id)}
                                                title="Удалить из друзей"
                                            >
                                                ×
                                            </button>
                                        </div>
                                    )}

                                    {friendStatus === "request_recieved" && (
                                        <div className="request-actions">
                                            <button 
                                                className="btn-accept" 
                                                onClick={() => acceptFriendRequest(element.id)}
                                            >
                                                Принять
                                            </button>
                                            <button 
                                                className="btn-reject-red" 
                                                onClick={() => rejectFriendRequest(element.id)}
                                            >
                                                Отклонить
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    )
}