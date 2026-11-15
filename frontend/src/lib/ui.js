import { h, render, Fragment, createPortal } from "../../vendor/preact/preact.js";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "../../vendor/preact/hooks.js";
import htm from "../../vendor/htm/htm.js";

const html = htm.bind(h);

export {
  html,
  h,
  render,
  Fragment,
  createPortal,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
};
