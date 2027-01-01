import { Component, type ReactNode } from 'react';

/** Keeps a failure in one part from blanking the page, such as a 3D chunk that a new deploy has replaced. */
export default class Guard extends Component<{children:ReactNode;fallback?:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){return this.state.failed?this.props.fallback??null:this.props.children}
}
