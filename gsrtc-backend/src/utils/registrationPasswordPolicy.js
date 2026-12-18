export const MIN_REGISTRATION_PASSWORD_CHARACTERS = 8;

export const isValidRegistrationPassword = (password) => (
  typeof password === 'string'
  && Array.from(password).length >= MIN_REGISTRATION_PASSWORD_CHARACTERS
);
