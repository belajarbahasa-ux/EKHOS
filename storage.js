
(function () {
  function normalizeProject(row) {
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      description: row.description,
      status: row.status,
      owner: row.owner,
      progress: Number(row.progress || 0),
      dueDate: row.due_date || "",
      createdBy: row.created_by,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  function toProjectRow(input) {
    return {
      name: input.name.trim(),
      category: input.category.trim(),
      description: input.description.trim(),
      status: input.status,
      owner: input.owner.trim(),
      progress: Number(input.progress) || 0,
      due_date: input.dueDate || null,
      updated_at: new Date().toISOString()
    };
  }

  function getClient() {
    const client = window.EKHSupabase?.client;
    if (!client) {
      throw new Error(window.EKHSupabase?.error || "Supabase belum tersedia.");
    }
    return client;
  }

  const StorageService = {
    mode: "supabase",

    async signIn(email, password) {
      const client = getClient();
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data.user;
    },

    async signOut() {
      const client = getClient();
      const { error } = await client.auth.signOut();
      if (error) throw error;
    },

    async getSession() {
      const client = getClient();
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      return data.session;
    },

    async getCurrentUser() {
      const client = getClient();
      const { data, error } = await client.auth.getUser();
      if (error) throw error;
      return data.user;
    },

    async getProjects() {
      const client = getClient();
      const { data, error } = await client
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data || []).map(normalizeProject);
    },

    async createProject(input) {
      const client = getClient();
      const user = await this.getCurrentUser();
      if (!user) throw new Error("Sesi pengguna tidak ditemui.");

      const payload = {
        ...toProjectRow(input),
        created_by: user.id
      };

      const { data, error } = await client
        .from("projects")
        .insert(payload)
        .select()
        .single();

      if (error) throw error;
      return normalizeProject(data);
    },

    async updateProject(id, changes) {
      const client = getClient();
      const { data, error } = await client
        .from("projects")
        .update(toProjectRow(changes))
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return normalizeProject(data);
    },

    async deleteProject(id) {
      const client = getClient();
      const { error } = await client
        .from("projects")
        .delete()
        .eq("id", id);

      if (error) throw error;
      return true;
    },

    async getCurrentProfile() {
      const client = getClient();
      const user = await this.getCurrentUser();
      if (!user) return null;

      const { data, error } = await client
        .from("profiles")
        .select("*")
        .eq("auth_user_id", user.id)
        .maybeSingle();

      if (error) throw error;
      return data;
    },

    async getProfiles() {
      const client = getClient();
      const { data, error } = await client
        .from("profiles")
        .select("*")
        .order("department", { ascending: true })
        .order("display_name", { ascending: true });

      if (error) throw error;
      return data || [];
    },

    async updateProfile(id, changes) {
      const client = getClient();
      const payload = {
        display_name: changes.displayName.trim(),
        email: changes.email?.trim() || null,
        job_title: changes.jobTitle.trim(),
        access_role: changes.accessRole,
        department: changes.department.trim(),
        primary_project: changes.primaryProject?.trim() || null,
        account_status: changes.accountStatus,
        joined_at: changes.joinedAt || null,
        team_group: changes.teamGroup,
        display_order: Number(changes.displayOrder) || 999,
        updated_at: new Date().toISOString()
      };

      const { data, error } = await client
        .from("profiles")
        .update(payload)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },



    async getTasks() {
      const client = getClient();
      const { data, error } = await client
        .from("tasks")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },

    async createTask(input) {
      const client = getClient();
      const { data: authData } = await client.auth.getUser();
      const payload = {
        project_id: input.projectId || null,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        expected_outcome: input.expectedOutcome?.trim() || null,
        assignee_profile_id: input.assigneeProfileId || null,
        reviewer_profile_id: input.reviewerProfileId || null,
        status: input.status,
        priority: input.priority,
        due_date: input.dueDate || null,
        created_by: authData?.user?.id || null
      };
      const { data, error } = await client.from("tasks").insert(payload).select().single();
      if (error) throw error;
      return data;
    },

    async updateTask(id, input) {
      const client = getClient();
      const payload = {
        project_id: input.projectId || null,
        title: input.title.trim(),
        description: input.description?.trim() || null,
        expected_outcome: input.expectedOutcome?.trim() || null,
        assignee_profile_id: input.assigneeProfileId || null,
        reviewer_profile_id: input.reviewerProfileId || null,
        status: input.status,
        priority: input.priority,
        due_date: input.dueDate || null,
        updated_at: new Date().toISOString()
      };
      const { data, error } = await client.from("tasks").update(payload).eq("id", id).select().single();
      if (error) throw error;
      return data;
    },

    async deleteTask(id) {
      const client = getClient();
      const { error } = await client.from("tasks").delete().eq("id", id);
      if (error) throw error;
      return true;
    },

    async createProfile(input) {
      const client = getClient();
      const payload = {
        display_name: input.displayName.trim(),
        email: input.email?.trim() || null,
        job_title: input.jobTitle.trim(),
        access_role: input.accessRole,
        department: input.department.trim(),
        primary_project: input.primaryProject?.trim() || null,
        account_status: input.accountStatus,
        joined_at: input.joinedAt || null,
        team_group: input.teamGroup,
        display_order: Number(input.displayOrder) || 999
      };

      const { data, error } = await client
        .from("profiles")
        .insert(payload)
        .select()
        .single();

      if (error) throw error;
      return data;
    },

    async deleteProfile(id) {
      const client = getClient();
      const { error } = await client
        .from("profiles")
        .delete()
        .eq("id", id);

      if (error) throw error;
      return true;
    },

    async linkProfileToAuthUser(profileId, email) {
      const client = getClient();

      const { data, error } = await client.rpc("link_profile_by_email", {
        target_profile_id: profileId,
        target_email: email.trim()
      });

      if (error) throw error;
      return data;
    },


    async testConnection() {
      const session = await this.getSession();
      return {
        configured: Boolean(window.EKHSupabase?.configured),
        authenticated: Boolean(session),
        userEmail: session?.user?.email || null
      };
    }
  };

  window.EKHStorage = StorageService;
})();
