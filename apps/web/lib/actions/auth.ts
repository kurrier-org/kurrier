"use server";

import type { FormState } from "@schema";
import * as auth from "@/lib/auth-internal";

export type FetchIsSignedInResult = auth.FetchIsSignedInResult;

export async function login(previousState: FormState, formData: FormData) {
	return auth.login(previousState, formData);
}

export async function signup(previousState: FormState, formData: FormData) {
	return auth.signup(previousState, formData);
}

export async function isSignedIn() {
	return auth.isSignedIn();
}

export async function signOut(redirectUrl?: string) {
	return auth.signOut(redirectUrl);
}

export async function getGravatarUrl(email: string, size = 80) {
	return auth.getGravatarUrl(email, size);
}
