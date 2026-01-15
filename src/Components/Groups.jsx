import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import OpenedGroup from "./OpenedGroup";
import "../Styles/Groups.css"

export default function Groups() {
  const [groups, setGroups] = useState([]);
  const [myGroups, setMyGroups] = useState([]);
  const [userID, setUserID] = useState(null);
  const [titleGroup, setTitleGroup] = useState("");
  const [descriptionGroup, setDescriptionGroup] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Получение ID пользователя
  useEffect(() => {
    async function getUserID() {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error) {
          console.error("Error getting user:", error);
          setError("Ошибка авторизации");
        } else {
          setUserID(data?.user?.id || null);
        }
      } catch (error) {
        console.error("Error in getUserID:", error);
        setUserID(null);
      }
    }
    getUserID();
  }, []);

  // Загрузка групп
  useEffect(() => {
    async function loadGroups() {
      if (!userID) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        // Загружаем все группы из таблицы Groups
        const { data: allGroups, error: groupsError } = await supabase
          .from("Groups")
          .select("*")
          .order("created_at", { ascending: false });

        if (groupsError) throw groupsError;

        if (allGroups) {
          setGroups(allGroups);
        }

        // Загружаем группы пользователя
        const { data: memberships, error: membersError } = await supabase
          .from("GroupMembers")
          .select("groupID")
          .eq("userID", userID);

        if (membersError) throw membersError;

        if (memberships && memberships.length > 0) {
          const groupIDs = memberships.map((m) => m.groupID);
          const { data: userGroups, error: userGroupsError } = await supabase
            .from("Groups")
            .select("*")
            .in("id", groupIDs);

          if (userGroupsError) throw userGroupsError;

          if (userGroups) {
            setMyGroups(userGroups);
          }
        }
      } catch (error) {
        console.error("Error loading groups:", error);
        setError("Ошибка загрузки групп: " + error.message);
      } finally {
        setLoading(false);
      }
    }

    if (userID !== null) {
      loadGroups();
    }
  }, [userID]);

  // Создание группы
  async function createGroupBD() {
    if (!titleGroup.trim() || !descriptionGroup.trim()) {
      alert("Пожалуйста, заполните все поля");
      return;
    }

    if (!userID) {
      alert("Пользователь не авторизован");
      return;
    }

    try {
      setError(null);

      // Создаем группу в таблице Groups
      const { data: newGroup, error: createError } = await supabase
        .from("Groups")
        .insert({
          name: titleGroup,
          description: descriptionGroup,
          creatorID: userID,
          created_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (createError) throw createError;

      if (newGroup) {
        // Добавляем создателя в участники группы
        const { error: memberError } = await supabase
          .from("GroupMembers")
          .insert({
            groupID: newGroup.id,
            userID: userID,
            role: "admin",
          });

        if (memberError) throw memberError;

        // Обновляем состояние групп - только один раз
        const updatedGroups = [newGroup, ...groups];
        setGroups(updatedGroups);
        
        // Для моих групп тоже обновляем один раз
        setMyGroups([newGroup, ...myGroups]);

        // Сбрасываем форму
        cancelCreating();

        alert("Группа успешно создана!");
      }
    } catch (error) {
      console.error("Error creating group:", error);
      setError("Ошибка при создании группы: " + error.message);
    }
  }

  // Вступление в группу
  async function joinGroup(groupID, groupName) {
    if (!userID) {
      alert("Пожалуйста, авторизуйтесь");
      return;
    }

    try {
      setError(null);

      // Проверяем, состоит ли уже пользователь в группе
      const { data: existingMembership, error: checkError } = await supabase
        .from("GroupMembers")
        .select("id")
        .eq("groupID", groupID)
        .eq("userID", userID);

      if (checkError) throw checkError;

      if (existingMembership && existingMembership.length > 0) {
        alert("Вы уже состоите в этой группе");
        return;
      }

      // Вступаем в группу
      const { error: joinError } = await supabase
        .from("GroupMembers")
        .insert({
          groupID: groupID,
          userID: userID,
          role: "member",
        });

      if (joinError) throw joinError;

      // Находим группу для добавления в мои группы
      const groupToAdd = groups.find((g) => g.id === groupID);
      if (groupToAdd) {
        setMyGroups((prev) => {
          if (!prev.some((g) => g.id === groupID)) {
            return [groupToAdd, ...prev];
          }
          return prev;
        });
      }

      alert(`Вы успешно вступили в группу "${groupName}"`);
    } catch (error) {
      console.error("Error joining group:", error);
      setError("Ошибка при вступлении в группу: " + error.message);
    }
  }

  // Покидание группы
  async function leaveGroup(groupID, groupName) {
    if (!window.confirm(`Вы уверены, что хотите покинуть группу "${groupName}"?`))
      return;

    try {
      setError(null);

      const { error: leaveError } = await supabase
        .from("GroupMembers")
        .delete()
        .eq("groupID", groupID)
        .eq("userID", userID);

      if (leaveError) throw leaveError;

      // Удаляем группу из списка "Мои группы"
      setMyGroups((prev) => prev.filter((g) => g.id !== groupID));

      alert(`Вы покинули группу "${groupName}"`);
    } catch (error) {
      console.error("Error leaving group:", error);
      setError("Ошибка при выходе из группы: " + error.message);
    }
  }

  // Открытие группы для просмотра
  function openGroup(group) {
    setSelectedGroup(group);
  }

  // Закрытие открытой группы
  function closeGroup() {
    setSelectedGroup(null);
  }

  function createGroup() {
    setIsCreating(true);
  }

  function cancelCreating() {
    setIsCreating(false);
    setTitleGroup("");
    setDescriptionGroup("");
  }

  const formatDate = (dateString) => {
    try {
      return new Date(dateString).toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } catch (e) {
      return "Дата не указана";
    }
  };

  if (loading) {
    return (
      <div className="loading-overlay">
        <div className="loading-spinner"></div>
        <p>Загрузка групп...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="groups-container">
        <div className="error-message">
          <h3>Произошла ошибка</h3>
          <p>{error}</p>
          <button onClick={() => window.location.reload()}>
            Обновить страницу
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="groups-container">
      {selectedGroup ? (
        <div className="opened-group-view">
          <div className="group-header">
            <button className="back-button" onClick={closeGroup}>
              ← Назад к списку групп
            </button>
            <div className="group-info">
              <h1>{selectedGroup.name}</h1>
              <p className="group-description">{selectedGroup.description}</p>
            </div>
          </div>
          <OpenedGroup groupID={selectedGroup.id} />
        </div>
      ) : (
        <>
          {isCreating ? (
            <div className="create-group-form">
              <h2>Создание новой группы</h2>
              <div className="form-group">
                <label>Название группы</label>
                <input
                  type="text"
                  value={titleGroup}
                  onChange={(e) => setTitleGroup(e.target.value)}
                  placeholder="Введите название группы"
                />
              </div>
              <div className="form-group">
                <label>Описание группы</label>
                <textarea
                  value={descriptionGroup}
                  onChange={(e) => setDescriptionGroup(e.target.value)}
                  placeholder="Опишите, о чем будет ваша группа"
                  rows="4"
                />
              </div>
              <div className="form-actions">
                <button className="btn-secondary" onClick={cancelCreating}>
                  Отмена
                </button>
                <button className="btn-primary" onClick={createGroupBD}>
                  Создать группу
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="page-header">
                <h1>Группы сообщества</h1>
                <button className="btn-primary" onClick={createGroup}>
                  Создать группу
                </button>
              </div>

              <div className="my-groups-section">
                <h2>Мои группы</h2>
                {myGroups.length === 0 ? (
                  <div className="empty-state">
                    <p>Вы пока не состоите ни в одной группе</p>
                    <p>Присоединяйтесь к группам ниже или создайте свою!</p>
                  </div>
                ) : (
                  <div className="groups-grid">
                    {myGroups.map((group) => (
                      <div key={group.id} className="group-card">
                        <div className="card-header">
                          <span className="group-date">{formatDate(group.created_at)}</span>
                          <span className="group-admin">Админ</span>
                        </div>
                        <div className="card-body">
                          <h3>{group.name}</h3>
                          <p className="description">{group.description}</p>
                        </div>
                        <div className="card-footer">
                          <button
                            className="btn-secondary"
                            onClick={() => openGroup(group)}
                          >
                            Открыть
                          </button>
                          <button
                            className="btn-danger"
                            onClick={() => leaveGroup(group.id, group.name)}
                          >
                            Покинуть
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="all-groups-section">
                <h2>Все группы</h2>
                <div className="groups-grid">
                  {groups.map((group) => {
                    const isMember = myGroups.some((g) => g.id === group.id);
                    
                    return (
                      <div key={group.id} className="group-card">
                        <div className="card-header">
                          <span className="group-date">{formatDate(group.created_at)}</span>
                          <span className="member-count">Участники: ?</span>
                        </div>
                        <div className="card-body">
                          <h3>{group.name}</h3>
                          <p className="description">{group.description}</p>
                        </div>
                        <div className="card-footer">
                          <button
                            className="btn-secondary"
                            onClick={() => openGroup(group)}
                          >
                            Открыть
                          </button>
                          {isMember ? (
                            <button
                              className="btn-danger"
                              onClick={() => leaveGroup(group.id, group.name)}
                            >
                              Покинуть
                            </button>
                          ) : (
                            <button
                              className="btn-success"
                              onClick={() => joinGroup(group.id, group.name)}
                            >
                              Вступить
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}