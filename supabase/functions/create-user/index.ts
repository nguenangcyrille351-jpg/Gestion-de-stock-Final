import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

const allowedRoles = ['admin', 'secretaire', 'magasinier'];
const allowedImageTypes: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const maxAvatarBytes = 3 * 1024 * 1024;

function response(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function decodeAvatar(data: string, contentType: string): Uint8Array {
  const base64 = data.replace(/^data:[^;]+;base64,/, '');
  const binary = atob(base64);
  if (binary.length > maxAvatarBytes) throw new Error('La photo ne doit pas dépasser 3 Mo.');
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  if (!allowedImageTypes[contentType]) throw new Error('Format de photo non accepté. Utilisez JPG, PNG ou WebP.');
  return bytes;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return response({ error: 'Non autorisé' }, 401);

    const userClient = createClient(supabaseUrl, authHeader.replace('Bearer ', ''), {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return response({ error: 'Non autorisé' }, 401);

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json();
    const action = body.action === 'update' || body.action === 'self_update' ? body.action : 'create';
    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role = allowedRoles.includes(body.role) ? body.role : 'magasinier';
    const avatarData = typeof body.avatar_data === 'string' ? body.avatar_data : '';
    const avatarContentType = typeof body.avatar_content_type === 'string' ? body.avatar_content_type : '';
    const avatarRemove = body.avatar_remove === true;
    const targetUserId = typeof body.user_id === 'string' ? body.user_id : userData.user.id;

    const { data: actorProfile, error: profileError } = await adminClient
      .from('profiles')
      .select('role, active')
      .eq('id', userData.user.id)
      .maybeSingle();
    const isAdmin = actorProfile?.role === 'admin' && actorProfile.active;
    if (profileError || !actorProfile || !actorProfile.active) {
      return response({ error: 'Accès refusé' }, 403);
    }
    if (action === 'self_update' && targetUserId !== userData.user.id) {
      return response({ error: 'Accès refusé' }, 403);
    }
    if (action !== 'self_update' && !isAdmin) {
      return response({ error: 'Accès refusé : administrateur requis' }, 403);
    }

    if (action === 'create' && (!email || !password)) return response({ error: 'Email et mot de passe requis' }, 400);
    if (password && password.length < 6) return response({ error: 'Le mot de passe doit contenir au moins 6 caractères' }, 400);

    if (action === 'create') {
      const { data: newUserData, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (createError || !newUserData.user) return response({ error: createError?.message || 'Erreur lors de la création' }, 400);
      targetUserId = newUserData.user.id;
    } else {
      if (!targetUserId) return response({ error: 'Utilisateur introuvable' }, 400);
      if (targetUserId === userData.user.id && body.active === false) return response({ error: 'Vous ne pouvez pas désactiver votre propre compte.' }, 400);
      const authUpdates: { email?: string; password?: string; user_metadata?: { full_name: string } } = {
        user_metadata: { full_name: fullName },
      };
      if (email) authUpdates.email = email;
      if (password) authUpdates.password = password;
      const { error: updateAuthError } = await adminClient.auth.admin.updateUserById(targetUserId, authUpdates);
      if (updateAuthError) return response({ error: updateAuthError.message }, 400);
    }

    let avatarUrl: string | null = null;
    if (avatarData) {
      const bytes = decodeAvatar(avatarData, avatarContentType);
      const extension = allowedImageTypes[avatarContentType];
      const path = `${targetUserId}.${extension}`;
      const { error: uploadError } = await adminClient.storage.from('avatars').upload(path, bytes, {
        contentType: avatarContentType,
        upsert: true,
      });
      if (uploadError) return response({ error: 'La photo n’a pas pu être enregistrée.' }, 400);
      avatarUrl = adminClient.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    }

    const profileUpdate: Record<string, unknown> = {
      full_name: fullName || null,
      role,
    };
    if (action === 'update' && typeof body.active === 'boolean') profileUpdate.active = body.active;
    if (avatarUrl) profileUpdate.avatar_url = avatarUrl;
    if (action === 'create' && email) profileUpdate.email = email;

    const { error: profileUpdateError } = await adminClient
      .from('profiles')
      .update(profileUpdate)
      .eq('id', targetUserId);
    if (profileUpdateError) return response({ error: profileUpdateError.message }, 500);

    return response({ id: targetUserId, email: email || undefined, avatar_url: avatarUrl }, action === 'create' ? 201 : 200);
  } catch (error) {
    return response({ error: error instanceof Error ? error.message : 'Erreur serveur' }, 500);
  }
});
